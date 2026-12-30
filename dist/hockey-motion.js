// Original procedural skating, informed by IIHF coaching descriptions. No EA
// motion-capture clips, joint curves or proprietary data are included.
// Metres/radians; rig local +Z forward, +X anatomical LEFT, +Y up.
import {WRIST_REFERENCE} from './wrist-motion-reference.js';
import {ACTION_TIMING} from './action-timing.js';
import {shotVariant} from './shot-variants.js';
import {sampleOneHandDeke,sampleOneHandDekeRecovery,ONE_HAND_DEKE_DURATION} from './one-hand-deke.js';
const TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const finite=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const damp=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-rate*dt));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const vectorMix=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const floorY=.12;
const BASE_TOP=[.22,1.12,.34],BASE_BOTTOM=[-.72,.038,.90];
const BACKHAND_TOP_SHIFT=.14;

function interpolateGesture(keys,time,continuous=false){
  let i=keys.length-2;
  for(let k=1;k<keys.length;k++)if(time<=keys[k].t){i=k-1;break;}
  const a=keys[i],b=keys[i+1],span=Math.max(1e-6,b.t-a.t),u=clamp((time-a.t)/span);
  // Monotone cubic tangents preserve speed through puck contact. The former
  // per-segment smoothstep stopped the blade at every key, including release.
  // Extrema stay bounded, so an ice-level blade cannot overshoot below ice.
  const scalar=get=>{
    if(!continuous)return mix(get(a),get(b),smooth(u));
    const slope=k=>(get(keys[k+1])-get(keys[k]))/(keys[k+1].t-keys[k].t);
    const tangent=k=>{
      if(k===0||k===keys.length-1)return 0;
      const d0=slope(k-1),d1=slope(k);if(d0*d1<=0)return 0;
      const h0=keys[k].t-keys[k-1].t,h1=keys[k+1].t-keys[k].t,w0=2*h1+h0,w1=h1+2*h0;
      return (w0+w1)/(w0/d0+w1/d1);
    };
    return (2*u**3-3*u*u+1)*get(a)+(u**3-2*u*u+u)*span*tangent(i)+(-2*u**3+3*u*u)*get(b)+(u**3-u*u)*span*tangent(i+1);
  };
  return {top:[0,1,2].map(k=>scalar(p=>p.top[k])),bottom:[0,1,2].map(k=>scalar(p=>p.bottom[k])),twist:scalar(p=>p.twist||0),lean:scalar(p=>p.lean||0),hip:scalar(p=>p.hip||0),weightShift:scalar(p=>p.weightShift||0)};
}

function fixedShaft(gesture){
  const d=gesture.top.map((x,i)=>x-gesture.bottom[i]),length=Math.hypot(...d)||1;
  gesture.top=gesture.bottom.map((x,i)=>x+d[i]*1.55/length);return gesture;
}

/** Live-game targets in seconds, sharing the engine's precise contact time. */
export function sampleActionGesture(type,elapsed=0,{duration,contact,charge=1,aim=0,variant,drawWon,entryShift=0,exitShift=entryShift}={}){
  if(type==='deke'){
    const end=Math.max(.02,finite(duration,ONE_HAND_DEKE_DURATION)),t=clamp(finite(elapsed),0,end);
    return {...sampleOneHandDeke(t,{duration:end,entryShift,exitShift}),twist:0,lean:0,hip:0,weightShift:0,grip:.28,plant:.25,
      elapsed:t,duration:end,contactTime:end,progress:t/end,contact:false,released:false,type};
  }
  const timing=ACTION_TIMING[type]||{duration:.42,release:.20};
  const end=Math.max(.02,finite(duration,timing.duration)),hit=clamp(finite(contact,timing.release),.005,end-.005),t=clamp(finite(elapsed),0,end);
  const idle={t:0,top:BASE_TOP,bottom:BASE_BOTTOM,twist:0},finish={...idle,t:end};
  // Keep both padded hands in front of the chest while the raised blade travels
  // around the shooting-side shoulder. The old rearward shaft put the lower
  // wrist inside the torso; changing only the elbow pole cannot fix that grip.
  const c=clamp(finite(charge,1)),wind={top:[.26,1.15,.56],bottom:[-.98,mix(.85,1.55,c),mix(.10,-.12,c)],twist:mix(-.22,-.40,c),lean:-.035,hip:-.025,weightShift:-.045};
  let keys,grip=.23,plant=.45;
  if(type==='windup')return {...fixedShaft(interpolateGesture([{...idle,t:0},{...wind,t:1}],smooth(c))),grip:.28,plant:.8,elapsed:0,duration:0,contactTime:null,progress:c,contact:false,released:false,type};
  if(type==='slapshot'){
    grip=.29;plant=1;
    keys=[{...wind,t:0},{...wind,t:hit*.24},
      {t:hit,top:[.13,1.10,.32],bottom:[-.63,.038,1.04],twist:.10,lean:.09,hip:-.035,weightShift:.035},
      {t:hit+(end-hit)*.34,top:[.16,1.12,.42],bottom:[-.49,.52,1.30],twist:.37,lean:.02,weightShift:.065},finish];
  }else if(type==='shoot'){
    plant=.82;
    keys=variant==='backhand'?[{...idle,top:[.34,1.12,.50],bottom:[.10,.038,.90]},
      {t:hit*.35,top:[.34,1.10,.50],bottom:[.10,.038,.90],twist:.12,lean:.02,weightShift:.025},
      {t:hit,top:[.34,1.15,.52],bottom:[.08,.038,1.04],twist:-.12,lean:.045,weightShift:.025},
      {t:hit+(end-hit)*.32,top:[.34,1.13,.57],bottom:[.16,.24,1.22],twist:-.27,weightShift:.045},
      {...finish,top:[.34,1.12,.50],bottom:[.10,.038,.90]}]:
      [idle,{t:hit*.35,top:[.17,1.10,.26],bottom:[-.78,.038,.52],twist:-.12,lean:.02,weightShift:-.025},
      {t:hit,top:[.12,1.15,.36],bottom:[-.65,.038,1.04],twist:.12,lean:.045,weightShift:.025},
      {t:hit+(end-hit)*.32,top:[.17,1.13,.41],bottom:[-.54,.24,1.22],twist:.27,weightShift:.045},finish];
  }else if(type==='pass'){
    plant=.30;
    // A backhand feeds the reverse face from the existing backhand carry.
    // Keep the blade on that side through release and return; reflecting a
    // forehand or ending at BASE_BOTTOM sweeps it across the whole body.
    const backhandReady={...idle,top:[.34,1.12,.50],bottom:[.10,.038,.90]};
    keys=variant==='backhand'?[backhandReady,
      {t:hit*.38,top:[.34,1.10,.48],bottom:[.14,.038,.86],twist:.06,weightShift:.01},
      {t:hit,top:[.34,1.15,.52],bottom:[.08,.038,1.04],twist:-.08,lean:.025,weightShift:.015},
      {t:hit+(end-hit)*.30,top:[.34,1.13,.57],bottom:[.02,.055,1.12],twist:-.13,weightShift:.02},
      {...backhandReady,t:end}]:
      [idle,{t:hit*.38,top:[.20,1.09,.30],bottom:[-.79,.038,.64],twist:-.06},
      {t:hit,top:[.15,1.11,.41],bottom:[-.56,.038,1.10],twist:.09,lean:.025},
      {t:hit+(end-hit)*.30,top:[.17,1.10,.43],bottom:[-.45,.065,1.21],twist:.14},finish];
  }else if(type==='poke'){
    grip=.19;plant=.20;
    // Defensive reach: a compact load, forward extension at the original
    // contact point, and a controlled withdrawal back to the ready stance.
    // This is a hand-authored approximation, not captured source animation.
    keys=[idle,{t:hit*.42,top:[.18,1.08,.37],bottom:[-.56,.038,1.05],twist:.01,lean:.035,weightShift:.012},
      {t:hit,top:[.14,1.05,.49],bottom:[-.43,.038,1.32],twist:.03,lean:.08,hip:-.018,weightShift:.025},
      {t:hit+(end-hit)*.18,top:[.14,1.05,.49],bottom:[-.43,.038,1.32],twist:.03,lean:.08,hip:-.018,weightShift:.025},
      {t:hit+(end-hit)*.58,top:[.19,1.10,.40],bottom:[-.61,.038,1.04],twist:.015,lean:.035,weightShift:.01},finish];
  }else if(type==='check'){
    plant=.65;
    keys=[idle,{t:hit,top:[.12,1.02,.29],bottom:[-.68,.055,.75],twist:-.21,lean:.10,hip:-.04},
      {t:hit+(end-hit)*.24,top:[.13,1.02,.32],bottom:[-.65,.055,.83],twist:-.14,lean:.07,hip:-.025},finish];
  }else if(type==='faceoff'){
    // Maintain the low draw stance. The lower hand loads the stick out to
    // the forehand, reaches across and rakes back as the puck hits the ice.
    // The engine alone decides possession at the dot. Split the follow-through
    // after that instant so the two blades don't shadow one another.
    const recoil=drawWon===false;
    grip=.29+.04*Math.sin(Math.PI*t/end);plant=.82;
    keys=[{t:0,top:[.17,1.04,.32],bottom:[-.39,.038,.76],twist:-.04,lean:.255,hip:-.114},
      {t:hit*.38,top:[.12,1.02,.37],bottom:[-.55,.065,.69],twist:-.17,lean:.27,hip:-.118,weightShift:-.03},
      {t:hit*.73,top:[.20,.99,.38],bottom:[-.37,.048,1.01],twist:-.10,lean:.285,hip:-.12,weightShift:-.017},
      {t:hit,top:[.26,.97,.32],bottom:[0,.038,.95],twist:.13,lean:.27,hip:-.118,weightShift:.034},
      {t:hit+(end-hit)*.41,top:[.25,1.0,.29],bottom:recoil?[-.19,.13,.86]:[-.12,.038,.67],twist:recoil?.08:.29,lean:.21,hip:-.099,weightShift:.039},
      {t:hit+(end-hit)*.70,top:[.21,1.05,.32],bottom:recoil?[-.44,.095,.85]:[-.41,.047,.706],twist:.11,lean:.13,hip:-.07,weightShift:.022},{...finish,bottom:[-.66,.038,.85]}];
  }else keys=[idle,finish];
  const variation=shotVariant(variant,type);
  if(variation){
    // The release key stays unchanged so puck physics and contact remain aligned.
    keys=keys.map(key=>{if(key.t===hit||key.t===end||(type==='shoot'&&key.t===0))return key;const before=key.t<hit,top=[...key.top],bottom=[...key.bottom];
      if(before){bottom[2]+=variation.back;bottom[0]+=variation.width; if(type==='slapshot')bottom[1]+=variation.lift*.5;}
      else {bottom[1]=Math.max(.038,bottom[1]+variation.lift);bottom[0]+=variation.width*.5;}
      return {...key,top,bottom,twist:(key.twist||0)+variation.twist*(before?-1:1)};
    });
  }
  const gesture=interpolateGesture(keys,t,type==='faceoff'||type==='shoot'||type==='slapshot'||type==='pass'&&variant==='backhand'),yaw=clamp(finite(aim),-.55,.55),weight=Math.sin(Math.PI*clamp(t/end));
  for(const point of [gesture.top,gesture.bottom]){const x=point[0],z=point[2],a=yaw*weight;point[0]=x*Math.cos(a)+z*Math.sin(a);point[2]=-x*Math.sin(a)+z*Math.cos(a);}
  gesture.twist+=yaw*.45*weight;
  return {...fixedShaft(gesture),grip,plant,elapsed:t,duration:end,contactTime:hit,progress:t/end,contact:Math.abs(t-hit)<1e-5,released:t>=hit-1e-9,type};
}

export function sampleWristReference(phase) {
  const p=clamp(finite(phase)),map=WRIST_REFERENCE.phaseMap;
  let sourceTime=map.at(-1)[1];
  for(let i=1;i<map.length;i++)if(p<=map[i][0]){const a=map[i-1],b=map[i];sourceTime=mix(a[1],b[1],(p-a[0])/(b[0]-a[0]));break;}
  const frames=WRIST_REFERENCE.frames;let a=frames[0],b=frames.at(-1);
  for(let i=1;i<frames.length;i++)if(sourceTime<=frames[i].sourceTime){a=frames[i-1];b=frames[i];break;}
  const t=smooth((sourceTime-a.sourceTime)/(b.sourceTime-a.sourceTime));
  const f={sourceTime};for(const key of ['hipOverAnkles','torsoTilt','shoulderHipRatio','wristSeparation'])f[key]=mix(a[key],b[key],t);
  const envelope=smooth(p/.07)*(1-smooth((p-.72)/.28));
  // The filmed player uses the opposite handedness. Mirror only the observed
  // lateral transfer; do not treat monocular inferred Z as calibrated depth.
  return {sourceTime,hipX:clamp(-f.hipOverAnkles*.19,-.085,.085)*envelope,
    roll:clamp(f.torsoTilt*.20,-.16,.16)*envelope,
    twist:clamp((1.6-f.shoulderHipRatio)*.16,-.12,.12)*envelope,
    gripFraction:.04+.19*mix(1,clamp(.94+.10*(f.wristSeparation/1.1-1),.90,1.08),envelope)};
}

/** Kinematic wrist-shot targets. Release occurs at phase .36. */
export function sampleShotGesture(phase) {
  const keys=[
    {t:0,top:[.22,1.12,.34],bottom:[-.72,.038,.90],twist:0},
    {t:.27,top:[.11,1.07,.19],bottom:[-.86,.065,-.12],twist:-.24},
    {t:.36,top:[.12,1.15,.36],bottom:[-.65,.038,1.04],twist:.12},
    {t:.65,top:[.17,1.13,.41],bottom:[-.60,.25,.98],twist:.29},
    {t:1,top:[.22,1.12,.34],bottom:[-.72,.038,.90],twist:0}
  ];
  const p=clamp(finite(phase));let a=keys[0],b=keys[1];
  for(let i=1;i<keys.length;i++)if(p<=keys[i].t){a=keys[i-1];b=keys[i];break;}
  const t=smooth((p-a.t)/(b.t-a.t));
  return {top:vectorMix(a.top,b.top,t),bottom:vectorMix(a.bottom,b.bottom,t),twist:mix(a.twist,b.twist,t)};
}

function forwardFoot(q,side,amplitude) {
  let x=.18,z=-.07,lift=0,yaw=side*.035,pitch=0,contact=true,stage='support';
  if(q<.36){const t=smooth(q/.36);z=mix(.10,-.07,t);}
  else if(q<.64){
    const t=smooth((q-.36)/.28);x=mix(.18,.45,t);z=mix(-.07,-.25,t);
    yaw=side*mix(.035,.59,t);stage='push';
  } else {
    const t=(q-.64)/.36,s=smooth(t);
    x=mix(.45,.18,s);z=mix(-.25,.10,s);lift=.085*Math.sin(Math.PI*t)**2;
    yaw=side*mix(.59,.035,s);pitch=.14*Math.sin(Math.PI*t);contact=false;stage='recovery';
  }
  return {position:[side*mix(.18,x,amplitude),floorY+lift*amplitude,mix(-.07,z,amplitude)],
    yaw:yaw*amplitude,pitch:pitch*amplitude,roll:0,contact:contact||amplitude<.002,stage};
}

function backwardFoot(q,side,amplitude) {
  // Backward C-cut: heel turns out, the pushing skate sweeps outward and
  // returns under the pelvis. The glide knee stays bent; both blades stay low.
  const s=Math.sin(Math.PI*q),c=Math.cos(TAU*q);
  return {position:[side*(.18+.18*s*s*amplitude),floorY,-.07+.14*Math.sin(TAU*q)*amplitude],
    yaw:-side*.49*s*s*amplitude,pitch:0,roll:side*.10*(1-c)*amplitude,
    contact:true,stage:q<.5?'push':'support'};
}

// A stable initial cycle offset avoids a whole line pushing in lockstep. It is
// visual phase only, not a claim about a real player's individual skating style.
export function skaterInitialPhase(player){
  const key=String(player?.id??'');if(!key)return 0;
  let hash=2166136261;for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
  return (hash>>>0)/4294967296;
}

/** One instance per skater. State is local to this object; input is never mutated. */
export function createHockeyMotion({phase=0}={}) {
  let state;
  function reset(player={}) {
    state={phase:((finite(phase)%1)+1)%1,speed:0,amplitude:0,back:0,brake:0,lean:0,
      turn:0,pivot:0,sideStep:0,hit:0,receive:0,block:0,gaze:0,hipYaw:0,bodyRoll:0,shoulderYaw:0,bodyBob:0,acceleration:0,angularVelocity:0,hipHeight:.825,torsoLean:.30,torsoYaw:0,
      vx:finite(player.vx),vz:finite(player.vz),heading:finite(player.heading),
      initialized:false,shotBlend:0,drawReady:0,plantSide:1,supportShift:0,actionShift:0,referenceHip:0,referenceRoll:0,referenceTwist:0,stickTop:[...BASE_TOP],stickBottom:[...BASE_BOTTOM],actionType:null,actionElapsed:0,actionStart:null};
  }
  reset();
  function update(player={},delta=1/60,{puckOwner}={}) {
    const dt=clamp(finite(delta),0,.10),vx=finite(player.vx),vz=finite(player.vz),heading=finite(player.heading,state.heading),handed=getGrip(player).sign;
    const speed=Math.hypot(vx,vz),forward=vx*Math.cos(heading)+vz*Math.sin(heading);
    const locomotion=player.locomotion?.source==='physics'?player.locomotion:null;
    // No verified skating cycles exist in the audited GLBs. Live gameplay
    // uses grounded stance IK, rather than presenting a procedural walk as one.
    const stanceOnly=locomotion?.clipStatus==='blocked-no-verified-skating-clips';
    const lateral=vx*Math.sin(heading)-vz*Math.cos(heading);
    const derivedAx=state.initialized&&dt>0?(vx-state.vx)/dt:0;
    const derivedAz=state.initialized&&dt>0?(vz-state.vz)/dt:0;
    const ax=finite(locomotion?.ax,finite(player.ax,derivedAx)),az=finite(locomotion?.az,finite(player.az,derivedAz));
    const tangential=speed>.25?(ax*vx+az*vz)/speed:0;
    const omega=finite(locomotion?.angularVelocity,finite(player.angularVelocity,state.initialized&&dt>0?angle(heading-state.heading)/dt:0));
    state.initialized=true;state.vx=vx;state.vz=vz;state.heading=heading;
    state.speed=damp(state.speed,speed,9,dt);
    state.acceleration=damp(state.acceleration,clamp(tangential,-16,12),7,dt);
    state.angularVelocity=damp(state.angularVelocity,clamp(omega,-4,4),8,dt);
    const brakeTarget=Number.isFinite(player.skateBrake)?clamp(player.skateBrake)*smooth(speed/1.2):smooth((-state.acceleration-1.5)/5)*smooth(speed/1.2);
    state.turn=damp(state.turn,smooth((Math.abs(state.angularVelocity)-.15)/.35)*smooth((speed-1)/2),7,dt);state.pivot=damp(state.pivot,player.skateMode==='pivot'?1:0,10,dt);
    const sideTarget=smooth((Math.abs(lateral)-.4)/1.2)*(1-smooth((Math.abs(forward)-.3)/1.0));
    state.sideStep=damp(state.sideStep,sideTarget*(1-state.pivot),8,dt);
    state.brake=damp(state.brake,brakeTarget,10,dt);
    state.back=damp(state.back,smooth((-forward-.2)/1.1),9,dt);
    const explicitShot=Number.isFinite(player.shotPhase)&&player.shotPhase>=0&&player.shotPhase<=1;
    const charge=clamp(finite(player.shotCharge,finite(player.shotPower)));
    const nativeRecovery=!explicitShot?sampleOneHandDekeRecovery(player.dekeRecovery):null;
    const actionType=nativeRecovery?'deke':!explicitShot&&(['shoot','slapshot','windup','pass','poke','check','faceoff','deke'].includes(player.action)?player.action:null);
    state.drawReady=damp(state.drawReady,player.faceoffReady?1:0,10,dt);
    const readyWeight=actionType==='faceoff'?0:state.drawReady;
    const forehand=explicitShot||['shoot','slapshot','windup','pass','deke'].includes(actionType),actionSide=forehand||actionType==='faceoff'?handed:1;
    const timing=ACTION_TIMING[actionType]||(actionType==='deke'?{duration:ONE_HAND_DEKE_DURATION,release:ONE_HAND_DEKE_DURATION}:{duration:.42,release:.20});
    const actionDuration=nativeRecovery?.duration??finite(player.actionDuration,timing.duration),elapsed=nativeRecovery?.elapsed??Math.max(0,actionDuration-finite(player.actionTimer,actionDuration));
    // Targets are authored for a right shot. Reflect the forehand motion, but
    // keep aiming in the requested world direction after that reflection.
    const actionGesture=nativeRecovery?{...nativeRecovery,twist:0,lean:0,hip:0,weightShift:0,grip:.28,plant:.25,contactTime:actionDuration,contact:false,released:false,type:'deke'}:actionType?sampleActionGesture(actionType,elapsed,{duration:actionDuration,contact:player.actionContact,charge,aim:actionSide*angle(heading-finite(player.actionAimHeading,heading)),variant:player.shotVariant,drawWon:player.drawWon,entryShift:player.dekeStartShift,exitShift:player.stickShift}):null;
    if(actionType!==state.actionType||(actionType&&elapsed<state.actionElapsed-1e-5)){
      if(state.actionType==='deke'&&actionType!=='deke'&&state.lastStick){
        if(state.nativeDekeRecovery&&(puckOwner===undefined||puckOwner===player.id)&&!(player.stun>0)){
          const end=sampleOneHandDekeRecovery({...state.nativeDekeRecovery,elapsed:state.nativeDekeRecovery.duration,exitShift:player.stickShift});
          state.stickTop=[...end.top];state.stickBottom=[...end.bottom];
        }else state.dekeReturn={top:[...state.lastStick.top],bottom:[...state.lastStick.bottom],arm:state.lastDekeArm,elapsed:0};
        const shift=clamp(finite(player.stickShift),-.25,.84);
        state.stickTop[0]-=shift*BACKHAND_TOP_SHIFT;state.stickTop[2]-=shift*.2;state.stickBottom[0]-=shift;
      }
      if(actionType==='deke')state.dekeReturn=null;
      state.actionFromWindup=state.actionType==='windup'&&actionType==='slapshot';
      if(!actionType&&['shoot','pass'].includes(state.actionType)&&state.actionVariant==='backhand'){
        // The action target already contains the lateral preparation. Carry
        // that pose into normal damping without applying stickShift twice.
        const shift=clamp(finite(player.stickShift),-.25,.84);
        state.stickTop[0]-=shift*BACKHAND_TOP_SHIFT;state.stickTop[2]-=shift*.2;state.stickBottom[0]-=shift;
        if(state.lastStick)state.backhandReturn={top:[...state.lastStick.top],bottom:[...state.lastStick.bottom],elapsed:0};
      }
      state.actionStart={top:[...state.stickTop],bottom:[...state.stickBottom]};
      if(['shoot','pass'].includes(actionType)&&player.shotVariant==='backhand'&&state.lastStick){state.actionStart={top:[...state.lastStick.top],bottom:[...state.lastStick.bottom]};state.backhandReturn=null;}
      else if(!state.actionType&&actionType&&Number.isFinite(player.stickShift)){state.actionStart.top[0]+=player.stickShift*BACKHAND_TOP_SHIFT;state.actionStart.top[2]+=player.stickShift*.2;state.actionStart.bottom[0]+=player.stickShift;}
    }
    state.nativeDekeRecovery=player.dekeRecovery?{...player.dekeRecovery}:null;
    state.actionType=actionType;state.actionElapsed=elapsed;state.actionVariant=actionType?player.shotVariant:null;
    const hitDuration=Math.max(.1,finite(player.actionDuration,1));
    const hitProgress=clamp(1-finite(player.actionTimer)/hitDuration);
    const hitTarget=player.action==='hit'?Math.sin(Math.PI*smooth(hitProgress))*clamp(finite(player.hitStrength,.6)):0;
    state.hit=damp(state.hit,hitTarget,16,dt);
    const receiveTarget=!actionType&&finite(player.receiveTimer)>0?Math.sin(Math.PI*clamp(1-player.receiveTimer/.34))*smooth(finite(player.receiveSpeed)/8):0;
    state.receive=damp(state.receive,receiveTarget,24,dt);
    state.block=damp(state.block,player.action==='block'&&finite(player.actionTimer)>0?1:0,10,dt);
    const hitX=finite(player.hitDirection?.x)*Math.sin(heading)-finite(player.hitDirection?.z)*Math.cos(heading);
    const hitZ=finite(player.hitDirection?.x)*Math.cos(heading)+finite(player.hitDirection?.z)*Math.sin(heading);
    const shooting=explicitShot||actionType==='shoot'||actionType==='slapshot'||actionType==='windup';
    const shotPhase=explicitShot?player.shotPhase:actionType==='shoot'
      ?(elapsed<actionGesture.contactTime?.36*elapsed/actionGesture.contactTime:.36+.64*(elapsed-actionGesture.contactTime)/(actionGesture.duration-actionGesture.contactTime)):.27*charge;
    const plant=explicitShot?1:actionGesture?.plant||0;
    state.shotBlend=damp(state.shotBlend,plant,plant?20:9,dt);
    if(forehand)state.plantSide=handed;else if(actionGesture)state.plantSide=1;
    const reference=sampleWristReference(shotPhase);
    const referenceWeight=explicitShot||actionType==='shoot'?state.shotBlend:0;
    state.referenceHip=damp(state.referenceHip,reference.hipX*referenceWeight*handed,10,dt);
    state.referenceRoll=damp(state.referenceRoll,reference.roll*referenceWeight*handed,14,dt);
    state.referenceTwist=damp(state.referenceTwist,reference.twist*referenceWeight*handed,14,dt);
    const glide=locomotion?locomotion.state==='glide':player.sequencePhase==='glide'||player.action==='glide'||(Number.isFinite(player.skateDrive)&&player.skateDrive<.04);
    const drive=Number.isFinite(player.skateDrive)?clamp(player.skateDrive,.15,1):1;
    const accelLoad=smooth(Math.max(0,state.acceleration)/5);
    // Acceleration needs visible pushes at low speed; glide and shots still
    // suppress the stride, and root movement remains owned by the simulation.
    const speedActivity=smooth((state.speed-.12)/2.5);
    const startActivity=.42*accelLoad*smooth((state.speed-.12)/.32);
    const activity=stanceOnly?0:drive*Math.max(speedActivity,startActivity)*(1-state.brake*.92)*(glide?0:1)*(1-state.shotBlend*.72);
    state.amplitude=damp(state.amplitude,activity,7,dt);
    const cadence=.63+.10*Math.min(state.speed,8)+.06*Math.max(0,state.acceleration);
    if(!stanceOnly&&!glide)state.phase=(state.phase+dt*cadence*smooth(state.speed/.5))%1;
    state.lean=damp(state.lean,clamp(Math.atan2(state.speed*state.angularVelocity,9.81),-.33,.33),7,dt);
    state.hipHeight=damp(state.hipHeight,.825-.043*accelLoad-.035*state.brake-.015*state.shotBlend-(player.drawRole==="C"?.119:player.drawRole==="D"?.078:.101)*readyWeight*(.85+.22*(player.drawLoad||0))+(actionGesture?.hip||0),10,dt);
    state.torsoLean=damp(state.torsoLean,.30+.14*accelLoad+.045*smooth(state.speed/7)-.10*state.back+.03*state.brake+(.19+.075*(player.drawLoad||0))*readyWeight+(actionGesture?.lean||0),9,dt);
    const gesture=actionGesture||sampleShotGesture(shotPhase),gestureSide=actionGesture?actionSide:state.plantSide;
    state.torsoYaw=damp(state.torsoYaw,clamp(Math.atan2(lateral,Math.max(1,Math.abs(forward))),-.35,.35)*.18+gesture.twist*state.shotBlend*gestureSide+state.referenceTwist,11,dt);
    const feet={};
    for(const [name,side,offset]of [['L',1,0],['R',-1,.5]]){
      const q=(state.phase+offset)%1,limp=finite(player.injuryTimer)>0&&player.injuryLeg===name?clamp(finite(player.injurySeverity))*.55:0;
      const foot=stanceOnly?{position:[side*.22,floorY,-.07],yaw:side*.035,pitch:0,roll:0,contact:true,stage:locomotion.state+'-stance'}:forwardFoot(q,side,state.amplitude*(1-limp));
      const back=stanceOnly?foot:backwardFoot(q,side,state.amplitude*(1-limp));
      foot.position=vectorMix(foot.position,back.position,state.back);
      foot.yaw=mix(foot.yaw,back.yaw,state.back);foot.pitch*=1-state.back;
      foot.roll=state.lean*.65+mix(0,back.roll,state.back);
      if(state.back>.995)foot.contact=true;
      // Side shuffle: alternating support and recovery, instead of a forward
      // stride when the skater moves across the direction they face.
      const sideBlend=(stanceOnly?0:1)*state.sideStep*(1-state.back)*(1-state.turn)*(1-state.brake)*(1-state.shotBlend),wave=Math.sin(TAU*q),stepDirection=Math.sign(lateral||1);
      const sideX=side*.20-stepDirection*.10*Math.cos(TAU*q)*state.amplitude,sideLift=.045*Math.max(0,wave)**2*state.amplitude;
      foot.position=vectorMix(foot.position,[sideX,floorY+sideLift,-.05],sideBlend);
      foot.yaw=mix(foot.yaw,-stepDirection*.22,sideBlend);
      if(sideBlend>.5){foot.contact=wave<=0;foot.stage=foot.contact?'side-support':'side-recovery';}
      // Crossovers: outside skate travels OVER the planted inside skate.
      const turnBlend=(stanceOnly?0:1)*state.turn*(1-state.back)*(1-state.brake)*(1-state.shotBlend),outside=side===Math.sign(state.angularVelocity||1),t=state.phase;
      let crossX,crossZ,crossLift,crossContact;
      if(outside){const u=t<.48?smooth(t/.48):smooth((t-.48)/.52);crossX=side*(t<.48?mix(.22,-.10,u):mix(-.10,.22,u));crossZ=t<.48?mix(-.16,.12,u):mix(.12,-.16,u);crossLift=t<.48?.065*Math.sin(Math.PI*t/.48)**2:0;crossContact=t>=.48;}
      else{const u=t<.48?smooth(t/.48):smooth((t-.48)/.52);crossX=side*(t<.48?mix(.19,.34,u):mix(.34,.19,u));crossZ=t<.48?mix(.08,-.16,u):mix(-.16,.08,u);crossLift=t>=.48?.05*Math.sin(Math.PI*(t-.48)/.52)**2:0;crossContact=t<.48;}
      foot.position=vectorMix(foot.position,[crossX,floorY+crossLift,crossZ],turnBlend);if(turnBlend>.5){foot.contact=crossContact;foot.stage=crossContact?'cross-support':'cross-recovery';}
      foot.yaw=mix(foot.yaw,-state.angularVelocity*.12,turnBlend);foot.roll+=-Math.sign(state.angularVelocity)*.10*turnBlend;
      const pivotYaw=clamp(Math.atan2(lateral,forward),-1.2,1.2);foot.yaw=mix(foot.yaw,pivotYaw,state.pivot);foot.position[0]=mix(foot.position[0],side*.27,state.pivot);if(state.pivot>.5){foot.position[1]=floorY;foot.contact=true;foot.stage='pivot-edge';}
      const brakeYaw=-Math.sign(player.brakeSide||state.angularVelocity||lateral||1)*1.35;
      foot.position=vectorMix(foot.position,[side*.27,floorY,side*.08-.07],state.brake);
      foot.yaw=mix(foot.yaw,brakeYaw,state.brake);foot.roll+=side*.13*state.brake;
      const shotPlant=state.shotBlend*.72;
      foot.position=vectorMix(foot.position,[side*.24,floorY,side*state.plantSide>0?.08:-.20],shotPlant);
      foot.position=vectorMix(foot.position,[side*.28,floorY,side>0?-.22:.17],state.block);
      if(state.block>.5){foot.contact=true;foot.stage='block-support';}
      if(foot.contact)foot.position[1]=floorY;
      foot.weight=foot.contact?1:0;feet[name]=foot;
    }
    // At least one foot is in contact by construction (64% stance duty per leg).
    // Shift mass toward the gliding leg while the opposite leg recovers.
    const sum=feet.L.weight+feet.R.weight||1;
    feet.L.weight/=sum;feet.R.weight/=sum;
    state.supportShift=damp(state.supportShift,(feet.L.weight-feet.R.weight)*.045*(1-state.shotBlend),7,dt);
    // Pelvis leads each push; shoulders counter-rotate and settle in glide.
    // These are local body offsets: gameplay remains the sole root-motion owner.
    const weightWave=stanceOnly?0:Math.sin(TAU*state.phase)*state.amplitude*(1-state.shotBlend)*(1-state.brake);
    state.hipYaw=damp(state.hipYaw,weightWave*.045,9,dt);
    state.shoulderYaw=damp(state.shoulderYaw,-weightWave*.065,7,dt);
    state.bodyRoll=damp(state.bodyRoll,-weightWave*.028,8,dt);
    state.bodyBob=damp(state.bodyBob,-Math.cos(2*TAU*state.phase)*.006*state.amplitude,9,dt);
    state.actionShift=damp(state.actionShift,(actionGesture?.weightShift||0)*actionSide,18,dt);
    const desiredTop=vectorMix(BASE_TOP,gesture.top,actionGesture?1:state.shotBlend),desiredBottom=vectorMix(BASE_BOTTOM,gesture.bottom,actionGesture?1:state.shotBlend);
    if(!actionGesture&&readyWeight>.001){const ready=sampleActionGesture('faceoff',0);for(let i=0;i<3;i++){desiredTop[i]=mix(desiredTop[i],ready.top[i],readyWeight);desiredBottom[i]=mix(desiredBottom[i],ready.bottom[i],readyWeight);}}
    if(!actionGesture){desiredTop[1]+=(state.hipHeight-.80)*(1-readyWeight);desiredTop[2]-=.055*state.receive;desiredTop[1]-=.025*state.receive;}
    if(actionGesture&&!nativeRecovery&&actionType!=='windup'&&actionType!=='faceoff'&&state.actionStart){
      const join=smooth(elapsed/(actionType==='deke'?.12:actionGesture.contactTime*(player.shotVariant==='backhand'||actionType==='slapshot'&&!state.actionFromWindup?1:.36)));
      for(let i=0;i<3;i++){desiredTop[i]=mix(state.actionStart.top[i],desiredTop[i],join);if(actionType!=='deke')desiredBottom[i]=mix(state.actionStart.bottom[i],desiredBottom[i],join);}
    }
    for(let i=0;i<3;i++){
      const exact=explicitShot||(actionGesture&&actionType!=='windup');
      state.stickTop[i]=exact?desiredTop[i]:damp(state.stickTop[i],desiredTop[i],actionType==='windup'?13:24,dt);
      state.stickBottom[i]=exact?desiredBottom[i]:damp(state.stickBottom[i],desiredBottom[i],actionType==='windup'?13:24,dt);
    }
    const top=[...state.stickTop],bottom=[...state.stickBottom];
    const shift=!actionType&&!explicitShot?clamp(finite(player.stickShift),-.25,.84):0;
    top[0]+=shift*BACKHAND_TOP_SHIFT;top[2]+=shift*.2;bottom[0]+=shift;
    if(state.backhandReturn&&!actionType){
      const returning=state.backhandReturn;returning.elapsed+=dt;const blend=smooth(returning.elapsed/.20);
      for(let i=0;i<3;i++){top[i]=mix(returning.top[i],top[i],blend);bottom[i]=mix(returning.bottom[i],bottom[i],blend);}
      if(blend>=1)state.backhandReturn=null;
    }
    let dekeArm=actionType==='deke'?{releaseWeight:actionGesture.releaseWeight,palmOffset:[...actionGesture.palmOffset],offsetSpace:actionGesture.offsetSpace,curl:actionGesture.curl,phase:actionGesture.phase}:null;
    if(state.dekeReturn){
      const returning=state.dekeReturn;returning.elapsed+=dt;const blend=smooth(returning.elapsed/.22),weight=1-blend;
      if(!actionType)for(let i=0;i<3;i++){top[i]=mix(returning.top[i],top[i],blend);bottom[i]=mix(returning.bottom[i],bottom[i],blend);}
      if(returning.arm){const p=clamp(returning.elapsed/.22),palmWeight=1-smooth(p/.72),fingerWeight=1-smooth((p-.72)/.28);dekeArm={releaseWeight:returning.arm.releaseWeight*weight,palmOffset:returning.arm.palmOffset.map(x=>x*palmWeight),offsetSpace:returning.arm.offsetSpace,curl:mix(.65,returning.arm.curl,fingerWeight),phase:'recover'};}
      if(blend>=1)state.dekeReturn=null;
    }
    state.lastDekeArm=dekeArm;
    // Normalise after blending and lateral shifts. fixedShaft returns a new
    // top array; ignoring that return left the rendered shaft length variable.
    const normalized=fixedShaft({top,bottom});top.splice(0,3,...normalized.top);
    state.lastStick={top:[...top],bottom:[...bottom]};
    top[0]*=handed;bottom[0]*=handed;
    const arms=dekeArm?{[getGrip(player).lowerHand]:{...dekeArm,palmOffset:dekeArm.palmOffset.map((x,i)=>i===0?x*handed:x)}}:undefined;
    // On the draw both gloves slide down the shaft together. Keep the butt
    // above the upper glove, and release the choke as the skater recovers.
    const drawGrip=actionType==='faceoff'?1-smooth((elapsed-actionGesture.contactTime)/(actionGesture.duration-actionGesture.contactTime)):player.faceoffReady&&player.drawRole==='C'?readyWeight:0;
    const topGripFraction=.04+.125*drawGrip;
    const lowerGripFraction=(actionGesture?.grip??mix(mix(.23,reference.gripFraction,state.shotBlend),.29,readyWeight))+.125*drawGrip;
    const gazeOffset=Number.isFinite(player.gazeYaw)?clamp(-angle(player.gazeYaw-heading),-1.05,1.05):0;
    state.gaze=damp(state.gaze,gazeOffset,8,dt);
    const blockSprawl=player.blockStyle==='sprawl';
    // Compress into a knee on a hard unbraced check, hold, then rise.
    const fall=player.motion33&&player.kneeFall33&&player.action==='hit'?
      smooth(hitProgress/.29)*(1-smooth((hitProgress-.52)/.48)):0;
    if(fall){
      for(const [side,foot] of Object.entries(feet)){
        const trailing=(side==='L')===(hitX>0);
        foot.position[2]+=(trailing?-.41:.24)*fall;
        foot.yaw+=(trailing?-.51:.22)*fall;
      }
    }
    return {hipHeight:mix(state.hipHeight+state.bodyBob-.29*fall,blockSprawl?.56:.66,state.block),pelvisYaw:state.hipYaw,headYaw:-state.shoulderYaw*.6-state.hipYaw+state.gaze,hipShift:[state.supportShift-state.lean*.07+state.referenceHip+state.actionShift+hitX*.025*state.hit,0,-.015*accelLoad+hitZ*.025*state.hit],
      torsoLean:mix(state.torsoLean+.29*fall-hitZ*.18*state.hit+.035*state.receive,blockSprawl?.68:.43,state.block),headCounterLean:-state.torsoLean*.96,torsoYaw:state.torsoYaw+state.shoulderYaw+hitX*.10*state.hit,lean:state.lean+state.bodyRoll+state.referenceRoll-hitX*.15*state.hit+(blockSprawl?.18*state.block:0),
      hitWeight:state.hit,receiveWeight:state.receive,
      turnWeight:state.turn,pivotWeight:state.pivot,brakeWeight:state.brake,feet,arms,stick:{top,bottom,blade:[...bottom],topGrip:vectorMix(top,bottom,topGripFraction),lowerGrip:vectorMix(top,bottom,lowerGripFraction),topGripFraction,lowerGripFraction,
        bladeLift:Math.max(0,bottom[1]-.038),shotPhase:explicitShot||actionType==='shoot'?shotPhase:null,actionType,shaftLength:1.55},
      action:actionGesture?{type:actionType,elapsed:actionGesture.elapsed,duration:actionGesture.duration,contactTime:actionGesture.contactTime,progress:actionGesture.progress,contact:actionGesture.contact,released:actionGesture.released}:null,
      reference:explicitShot||actionType==='shoot'?{source:WRIST_REFERENCE.source,sourceTime:reference.sourceTime,hipX:state.referenceHip,roll:state.referenceRoll,twist:state.referenceTwist}:null,
      phase:state.phase,mode:state.block>.5?(blockSprawl?'block-sprawl':'block-knee'):actionType==='shoot'?'wrist':actionType|| (shooting?'shoot':state.brake>.45?'brake':state.pivot>.5?'pivot':state.turn>.5?'crossover':state.back>.5?'backward':state.sideStep>.5?'side':glide?'glide':state.speed>.25?'forward':'idle'),
      speed:state.speed,acceleration:state.acceleration,angularVelocity:state.angularVelocity};
  }
  return {update,reset};
}

import {getGrip} from './handedness.js';
