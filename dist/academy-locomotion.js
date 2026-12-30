// Hand-authored lower-body TARGET keyframes for the existing native rig.
// These are not MoCap, imported animation clips, or a skating-physics solver.
// Physics owns root position, velocity and heading. The existing renderer owns
// leg IK and grounds the actual rigid runner after boot calibration.
// Pre-calibration coordinates: +X anatomical left, +Y up, +Z forward, metres.
const FLOOR=.12;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
const mix=(a,b,t)=>a+(b-a)*t;
const clone=value=>JSON.parse(JSON.stringify(value));
const freeze=value=>{for(const child of Object.values(value))if(child&&typeof child==='object')freeze(child);return Object.freeze(value);};

// [phase, lateral distance, fore/aft, lift, outward yaw, pitch, edge roll, load]
// Contact is removed only for the authored recovery interval; no wave or sine
// function generates a walking stride. Every release and landing has zero lift.
const FORWARD=[
 [0,.19,.10,0,.035,0,0,0], [.10,.19,.055,0,.045,0,.025,.90],
 [.26,.23,-.025,0,.16,0,.07,.80], [.44,.34,-.15,0,.40,0,.12,.32],
 [.58,.39,-.22,0,.55,0,.13,0], [.62,.39,-.22,.006,.52,.01,.10,0],
 [.76,.29,-.15,.064,.22,.055,.025,0], [.89,.19,.005,.042,.07,.025,0,0],
 [1,.19,.10,0,.035,0,0,0]
];
const BACKWARD=[
 [0,.20,-.07,0,-.035,0,0,.30], [.12,.22,-.025,0,-.16,0,.035,.65],
 [.32,.32,.075,0,-.44,0,.09,.60], [.48,.35,.12,0,-.49,0,.10,.15],
 [.66,.30,.085,0,-.31,0,.055,.10], [.84,.22,-.015,0,-.10,0,.015,.25],
 [1,.20,-.07,0,-.035,0,0,.30]
];
// Lateral shuffle is an authored pair, not a mirrored forward stride. The lead
// blade opens first; the trailing blade pushes then recovers under the pelvis.
// [phase, leadX,leadLift,trailX,trailLift,leadLoad,trailLoad]
const LATERAL=[
 [0,.22,0,-.22,0,.45,.55], [.08,.22,0,-.23,0,.05,.95],
 [.23,.35,.045,-.25,0,0,1], [.38,.37,0,-.27,0,.80,.20],
 [.52,.29,0,-.31,0,1,0], [.68,.24,0,-.16,.045,1,0],
 [.86,.22,0,-.14,.025,1,0], [1,.22,0,-.22,0,.45,.55]
];
// [phase, stance width, leftZ, rightZ, parallel blade yaw, edge, hip, lean]
const BRAKING=[
 [0,.22,-.07,-.07,0,0,.805,.32], [.22,.245,-.015,-.105,.38,.045,.785,.36],
 [.58,.27,.015,-.145,1.16,.11,.765,.38], [1,.27,.015,-.145,1.32,.12,.775,.34]
];
const PIVOT=[
 // [phase, leftX,leftZ,leftYaw,rightX,rightZ,rightYaw,hip]
 [0,.22,-.07,.035,-.22,-.07,-.035,.805],
 [.26,.24,-.055,.40,-.23,-.08,-.09,.79],
 [.52,.27,-.06,.93,-.24,-.09,-.22,.785],
 [.76,.27,-.08,1.18,-.26,-.09,-.52,.79],
 [1,.24,-.07,.60,-.24,-.07,-.60,.80]
];

export const ACADEMY_LOCOMOTION_CLIPS=freeze({
 provenance:'Original authored target keyframes; native53+10 rig; no MoCap or imported skating-clip claim',
 status:'authored-targets-require-four-view-visual-review',
 rootMotion:false,preCalibration:true,contactOwner:'existing runner-support and leg/boot IK',
 modes:{
  idle:{loop:false,duration:0,description:'Balanced two-blade ready stance'},
  glide:{loop:false,duration:0,description:'Quiet two-blade glide; no alternating foot recovery'},
  forward:{loop:true,cycleDistance:3.8,recovery:[.58,1],frames:FORWARD,description:'Load, diagonal edge push, release, low recovery, landing'},
  backward:{loop:true,cycleDistance:2.5,recovery:null,frames:BACKWARD,description:'Grounded backward C-cut and return, alternating load'},
  lateral:{loop:true,cycleDistance:1.3,recovery:[[.08,.38],[.52,1]],frames:LATERAL,description:'Lead step and trailing push/recovery'},
  braking:{loop:false,duration:.42,frames:BRAKING,description:'Set blades progressively across travel; physics supplies deceleration'},
  pivot:{loop:false,duration:.66,frames:PIVOT,description:'Open-hip edge pivot target; root rotation remains physical'},
  turn:{loop:false,duration:0,description:'Two-blade edge turn, bank matched to actual speed/angular velocity'}
 }
});

function scalar(keys,phase,index){
 let i=keys.length-2;for(let k=1;k<keys.length;k++)if(phase<=keys[k][0]){i=k-1;break;}
 const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=clamp((phase-a[0])/h);
 const slope=k=>(keys[k+1][index]-keys[k][index])/(keys[k+1][0]-keys[k][0]);
 const tangent=k=>{
  if(k===0||k===keys.length-1)return 0;
  const left=slope(k-1),right=slope(k);if(left*right<=0)return 0;
  const h0=keys[k][0]-keys[k-1][0],h1=keys[k+1][0]-keys[k][0],w0=2*h1+h0,w1=h1+2*h0;
  return(w0+w1)/(w0/left+w1/right);
 };
 return(2*u**3-3*u*u+1)*a[index]+(u**3-2*u*u+u)*h*tangent(i)+(-2*u**3+3*u*u)*b[index]+(u**3-u*u)*h*tangent(i+1);
}
const at=(keys,p)=>keys[0].map((_,i)=>i?scalar(keys,p,i):p);
const foot=(x,z= -.07,{lift=0,yaw=0,pitch=0,roll=0,weight=.5,stage='support'}={})=>({position:[x,FLOOR+Math.max(0,lift),z],yaw,pitch,roll,contact:lift<1e-7,weight,stage});
function normalizeWeights(feet){
 for(const f of Object.values(feet))if(!f.contact)f.weight=0;
 const sum=feet.L.weight+feet.R.weight;
 if(sum>1e-9){feet.L.weight/=sum;feet.R.weight/=sum;}
 else{feet.L.weight=feet.L.contact?.5:0;feet.R.weight=feet.R.contact?.5:0;}
}
function basePose(mode,speed=0){
 return{hipHeight:mode==='idle'?.825:.805,hipShift:[0,0,-.012],torsoLean:.32,headCounterLean:-.30,pelvisYaw:0,lean:0,
  feet:{L:foot(.22,-.07,{yaw:.035,stage:mode+'-support'}),R:foot(-.22,-.07,{yaw:-.035,stage:mode+'-support'})}};
}
function observations(player){
 const heading=finite(player.heading),vx=finite(player.vx),vz=finite(player.vz),speed=Math.hypot(vx,vz),l=player.locomotion;
 return{speed,forward:vx*Math.cos(heading)+vz*Math.sin(heading),lateral:vx*Math.sin(heading)-vz*Math.cos(heading),
  angularVelocity:finite(l?.angularVelocity,finite(player.angularVelocity)),drive:clamp(finite(l?.drive,finite(player.skateDrive,1))),brake:clamp(finite(l?.brake,finite(player.skateBrake)))};
}
function modeName(mode){if(mode==='side'||mode==='sideways')return'lateral';if(mode==='brake'||mode==='stop')return'braking';if(!ACADEMY_LOCOMOTION_CLIPS.modes[mode])throw new RangeError('Unknown academy locomotion mode: '+mode);return mode;}

/** Pure target sampler. Phase is0..1; use the controller for physical phase. */
export function sampleAcademyLocomotion(mode,phase=0,player={},options={}){
 mode=modeName(mode);const o=observations(player),p=clamp(finite(phase)),pose=basePose(mode,o.speed),direction=Math.sign((options.direction??player.academyDirection??(mode==='lateral'?o.lateral:o.angularVelocity))||1);
 if(mode==='forward'||mode==='backward'){
  for(const [side,sign,offset]of[['L',1,0],['R',-1,.5]]){
   const q=(p+offset)%1,row=at(mode==='forward'?FORWARD:BACKWARD,q),recovery=mode==='forward'&&q>.58;
   pose.feet[side]=foot(sign*row[1],row[2],{lift:row[3],yaw:sign*row[4],pitch:row[5],roll:sign*row[6],weight:row[7],stage:mode+'-'+(recovery?'recovery':q<.26?'load':'push')});
  }
  pose.hipHeight=mode==='forward'?.797:.795;pose.torsoLean=mode==='forward'?.34:.245;
 }else if(mode==='lateral'){
  const row=at(LATERAL,p),lead=direction>0?'L':'R',trail=direction>0?'R':'L';
  pose.feet[lead]=foot(direction*row[1],-.065,{lift:row[2],yaw:direction*-.09,roll:direction*.025,weight:row[5],stage:row[2]>1e-7?'lateral-lead-recovery':'lateral-lead-support'});
  pose.feet[trail]=foot(direction*row[3],-.075,{lift:row[4],yaw:direction*-.12,roll:-direction*.07,weight:row[6],stage:row[4]>1e-7?'lateral-trailing-recovery':'lateral-trailing-push'});
  pose.hipHeight=.795;pose.torsoLean=.30;
 }else if(mode==='braking'){
  const row=at(BRAKING,p),side=Math.sign((options.direction??player.brakeSide??o.angularVelocity)||1);
  pose.feet={L:foot(row[1],row[2],{yaw:-side*row[4],roll:row[5],weight:.56,stage:'braking-edge-plant'}),R:foot(-row[1],row[3],{yaw:-side*row[4],roll:-row[5],weight:.44,stage:'braking-edge-plant'})};
  pose.hipHeight=row[6];pose.torsoLean=row[7];pose.lean=-side*.055*smooth(p);
 }else if(mode==='pivot'){
  const row=at(PIVOT,p),side=direction,swap=side<0;
  const left=foot(row[1],row[2],{yaw:row[3],weight:.65,stage:'pivot-inside-support'}),right=foot(row[4],row[5],{yaw:row[6],weight:.35,stage:'pivot-outside-edge'});
  if(swap){left.position[0]*=-1;right.position[0]*=-1;left.yaw*=-1;right.yaw*=-1;pose.feet={L:right,R:left};}else pose.feet={L:left,R:right};
  pose.hipHeight=row[7];pose.torsoLean=.30;pose.pelvisYaw=side*.12*smooth(p);
 }else if(mode==='turn'){
  const bank=clamp(Math.atan2(o.speed*o.angularVelocity,9.81),-.28,.28);pose.lean=bank;pose.hipHeight=.79;
  pose.feet.L.roll=pose.feet.R.roll=bank*.58;pose.feet.L.yaw=pose.feet.R.yaw=-clamp(o.angularVelocity*.09,-.24,.24);
  pose.feet.L.position[2]=-.07-direction*.065;pose.feet.R.position[2]=-.07+direction*.065;
  pose.feet.L.weight=direction>0?.62:.38;pose.feet.R.weight=1-pose.feet.L.weight;
 }
 normalizeWeights(pose.feet);
 const loadX=pose.feet.L.position[0]*pose.feet.L.weight+pose.feet.R.position[0]*pose.feet.R.weight;
 pose.hipShift[0]=clamp(loadX*.18,-.065,.065);pose.headCounterLean=-pose.torsoLean*.96;
 return pose;
}

function blendPose(a,b,t){
 const out={};for(const name of['hipHeight','torsoLean','headCounterLean','pelvisYaw','lean'])out[name]=mix(a[name],b[name],t);
 out.hipShift=a.hipShift.map((n,i)=>mix(n,b.hipShift[i],t));out.feet={};
 for(const side of['L','R']){const x=a.feet[side],y=b.feet[side],f={position:x.position.map((n,i)=>mix(n,y.position[i],t)),yaw:mix(x.yaw,y.yaw,t),pitch:mix(x.pitch,y.pitch,t),roll:mix(x.roll,y.roll,t),weight:mix(x.weight,y.weight,t),stage:t<1?'transition-'+y.stage:y.stage};f.contact=f.position[1]<=FLOOR+1e-7;out.feet[side]=f;}
 normalizeWeights(out.feet);return out;
}
function inferredMode(player){
 const o=observations(player),state=player.locomotion?.state;
 if(state==='braking'||o.brake>.12)return'braking';if(o.speed<.10)return'idle';
 if(state==='glide'||o.drive<.04)return'glide';if(player.skateMode==='pivot')return'pivot';
 if(Math.abs(o.angularVelocity)>.65&&o.speed>.8)return'turn';
 if(o.forward<-.30)return'backward';if(Math.abs(o.lateral)>Math.abs(o.forward)*1.25)return'lateral';return'forward';
}

/** Call ONCE from the existing fixed simulation tick, never the render loop.
 * Reads the final physical root and velocity. It cannot write or integrate root.
 * A mode transition settles to its authored plant before phase resumes, so a
 * previous recovery foot cannot be blended against a new airborne support leg.
 */
export function createAcademyLocomotion({mode=null,phase=0,transition=.18}={}){
 let state;
 const reset=(player={})=>{state={mode:null,phase:clamp(finite(phase)),elapsed:0,entryElapsed:0,from:null,pose:null,x:player.x,z:player.z,previousSpeed:observations(player).speed,distance:0,rootResets:0};};reset();
 function update(player={},delta=1/90,options={}){
  const dt=clamp(finite(delta),0,.1),next=modeName(options.mode??player.academyLocomotionMode??mode??inferredMode(player)),o=observations(player);
  let distance=(state.previousSpeed+o.speed)*.5*dt,source='final-physics-velocity';
  if(Number.isFinite(player.x)&&Number.isFinite(player.z)&&Number.isFinite(state.x)&&Number.isFinite(state.z)){
   const travelled=Math.hypot(player.x-state.x,player.z-state.z),maximum=Math.max(.12,(Math.max(state.previousSpeed,o.speed)+1)*dt*3);
   if(travelled<=maximum){distance=travelled;source='physical-root-displacement';}else{distance=0;source='root-reset-ignored';state.rootResets++;}
  }
  state.x=player.x;state.z=player.z;state.previousSpeed=o.speed;
  if(next!==state.mode){state.from=state.pose?clone(state.pose):null;state.mode=next;if(state.pose!==null)state.phase=0;state.elapsed=0;state.entryElapsed=0;}
  const entering=!!state.from&&state.entryElapsed<transition;
  if(entering)state.entryElapsed=Math.min(transition,state.entryElapsed+dt);
  else{
   state.elapsed+=dt;const clip=ACADEMY_LOCOMOTION_CLIPS.modes[next];
   if(clip.loop){state.distance+=distance;state.phase=(state.phase+distance/clip.cycleDistance)%1;}
   else if(clip.duration>0)state.phase=clamp(state.elapsed/clip.duration);else state.phase=0;
  }
  const target=sampleAcademyLocomotion(next,state.phase,player,options);
  state.pose=entering?blendPose(state.from,target,smooth(state.entryElapsed/Math.max(1e-9,transition))):target;
  state.distanceSource=source;return clone(state.pose);
 }
 return{update,reset,get diagnostics(){return{mode:state.mode,phase:state.phase,elapsed:state.elapsed,distance:state.distance,distanceSource:state.distanceSource,rootResets:state.rootResets,source:ACADEMY_LOCOMOTION_CLIPS.provenance,status:ACADEMY_LOCOMOTION_CLIPS.status};}};
}
