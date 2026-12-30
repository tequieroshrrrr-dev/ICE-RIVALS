import {getGrip} from './handedness.js';

// These are manually authored 3D point approximations, not motion capture.
// Source branch 0/6 is blue/left in its drawing, despite the Y-left axes label;
// the branch occupies negative Y, just like the earlier goalkeeper pack.
export const REFERENCE_JOINT_NAMES=Object.freeze(['left_hip','left_knee','left_ankle','right_hip','right_knee','right_ankle','left_shoulder','left_elbow','left_wrist','right_shoulder','right_elbow','right_wrist','pelvis','chest','neck','head']);
export const REFERENCE_MOVES=Object.freeze([
  ['reference-01','Стойка и ведение',3],['reference-02','Перекладка шайбы',3],
  ['reference-03','Быстрое нажатие · короткий бросок',1.8],['reference-04','Длинный кистевой',4],
  ['reference-05','С паса · в касание',2.2],['reference-06','Бросок прямо с крюка',1.8],
  ['reference-07','Щелчок с высоким замахом',3.5],['reference-08','Возврат после броска',2.4],
].map(([id,name,duration],index)=>Object.freeze({id,name,duration,index,fps:20})));

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>a.map((x,i)=>x-b[i]),length=v=>Math.hypot(...v),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=(v,fallback=[0,-1,0])=>length(v)>1e-8?v.map(x=>x/length(v)):[...fallback];
const point=p=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<100);
const equalPoint=(a,b)=>length(sub(a,b))<1e-6;
const pairings=[[12,13,0],[13,14,1],[14,15,2],[0,1,3],[1,2,4],[3,4,7],[4,5,8],[0,3,11],[6,7,12],[7,8,13],[9,10,15],[10,11,16],[6,9,18]];
let archive,pending;

export function setReferenceMoves(value){
  if(value?.format!=='procedural-world-points-v1'||value.axes!=='X forward, Y left, Z up'||value.clips?.length!==8)throw Error('Неверный формат reference moves');
  for(const [index,clip]of value.clips.entries()){
    if(!Number.isFinite(clip.fps)||clip.fps<=0||!Number.isFinite(clip.duration)||clip.duration<=0||clip.frames?.length<2||Math.abs(clip.duration-REFERENCE_MOVES[index].duration)>.001)throw Error('Неверная длительность reference clip');
    let previous=-Infinity;
    for(const frame of clip.frames){
      if(!Number.isFinite(frame.time)||frame.time<=previous||frame.time<0||frame.time>clip.duration||frame.joints?.length!==16||!frame.joints.every(point)||frame.segments?.length!==21||frame.segments.some(s=>!Array.isArray(s)||!point(s[0])||!point(s[1]))||frame.puck!==null&&!point(frame.puck))throw Error('Неверные точки reference clip');
      for(const [a,b,s]of pairings)if(!equalPoint(frame.joints[a],frame.segments[s][0])||!equalPoint(frame.joints[b],frame.segments[s][1]))throw Error('Несогласованный порядок суставов reference clip');
      if(!equalPoint(frame.segments[19][1],frame.segments[20][0])||length(sub(frame.segments[19][1],frame.segments[19][0]))<.5)throw Error('Неверный reference shaft');
      previous=frame.time;
    }
  }
  // Keep outside callers from mutating a loaded asset after it was validated.
  archive=structuredClone(value);return REFERENCE_MOVES;
}

export function loadReferenceMoves(){
  if(archive)return Promise.resolve(REFERENCE_MOVES);
  return pending||=fetch(new URL('./assets/reference-moves/poses.json',import.meta.url)).then(response=>{if(!response.ok)throw Error('Reference moves HTTP '+response.status);return response.json();}).then(setReferenceMoves).catch(error=>{pending=null;throw error;});
}

export const referenceToRig=([forward,right,up])=>[-right,up,forward];
function info(id){const clip=REFERENCE_MOVES.find(c=>c.id===id);if(!clip)throw Error('Неизвестный reference clip '+id);return clip;}
function interpolatedFrame(metadata,time){
  if(!archive)throw Error('Reference moves ещё не загружены');
  const clip=archive.clips[metadata.index],frames=clip.frames,t=clamp(Number.isFinite(time)?time:0,0,clip.duration);
  let low=0,high=frames.length-1;while(low+1<high){const middle=(low+high)>>1;if(frames[middle].time<=t)low=middle;else high=middle;}
  const a=frames[low],b=frames[high],u=clamp((t-a.time)/(b.time-a.time),0,1),mixPoint=(x,y)=>x.map((v,i)=>lerp(v,y[i],u));
  const frame={time:t,joints:a.joints.map((p,i)=>mixPoint(p,b.joints[i])),segments:a.segments.map((s,i)=>[mixPoint(s[0],b.segments[i][0]),mixPoint(s[1],b.segments[i][1])]),puck:a.puck&&b.puck?mixPoint(a.puck,b.puck):null};
  // Interpolating two endpoint positions shortens a rotating stick. Preserve
  // its authored rigid length, then put both source grips on that one shaft.
  const shaft=frame.segments[19],axis=unit(sub(shaft[0],shaft[1])),shaftLength=lerp(length(sub(a.segments[19][0],a.segments[19][1])),length(sub(b.segments[19][0],b.segments[19][1])),u);
  shaft[0]=shaft[1].map((v,i)=>v+axis[i]*shaftLength);
  const blade=frame.segments[20],bladeAxis=unit(sub(blade[1],blade[0])),bladeLength=lerp(length(sub(a.segments[20][1],a.segments[20][0])),length(sub(b.segments[20][1],b.segments[20][0])),u);
  blade[0]=[...shaft[1]];blade[1]=blade[0].map((v,i)=>v+bladeAxis[i]*bladeLength);
  for(const [shoulderIndex,elbowIndex,wristIndex]of[[6,7,8],[9,10,11]]){
    const gripFraction=lerp(fraction(a.joints[wristIndex],a.segments[19][0],a.segments[19][1]),fraction(b.joints[wristIndex],b.segments[19][0],b.segments[19][1]),u);
    const wrist=shaft[0].map((v,i)=>lerp(v,shaft[1][i],gripFraction)),shoulder=frame.joints[shoulderIndex],pole=elbowPole(shoulder,frame.joints[elbowIndex],wrist),toward=unit(sub(wrist,shoulder)),distance=length(sub(wrist,shoulder));
    const upper=lerp(length(sub(a.joints[elbowIndex],a.joints[shoulderIndex])),length(sub(b.joints[elbowIndex],b.joints[shoulderIndex])),u),lower=lerp(length(sub(a.joints[wristIndex],a.joints[elbowIndex])),length(sub(b.joints[wristIndex],b.joints[elbowIndex])),u);
    const reach=clamp(distance,Math.abs(upper-lower)+1e-8,upper+lower-1e-8),along=(upper*upper-lower*lower+reach*reach)/(2*reach),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
    frame.joints[wristIndex]=shoulder.map((v,i)=>v+toward[i]*reach);
    frame.joints[elbowIndex]=shoulder.map((v,i)=>v+toward[i]*along+pole[i]*bend);
  }
  return frame;
}
function elbowPole(shoulder,elbow,wrist){
  const axis=unit(sub(wrist,shoulder)),towardElbow=sub(elbow,shoulder),projection=dot(towardElbow,axis);
  return unit(towardElbow.map((v,i)=>v-axis[i]*projection));
}
function fraction(p,a,b){const v=sub(b,a);return clamp(dot(sub(p,a),v)/Math.max(1e-8,dot(v,v)),0,1);}

/** Stateless pose targets in rig coordinates: +X anatomical left, +Y up, +Z forward. */
export function retargetReferenceMove(id,time,player={}){
  const metadata=info(id);return retargetReferenceFrame(metadata,interpolatedFrame(metadata,time),player,archive.provenance);
}
export function retargetReferenceFrame(metadata,raw,player={},provenance){
  const id=metadata.id,mirror=getGrip({...player,goalie:false}).shoots==='L',map=p=>{const r=referenceToRig(p);if(mirror)r[0]*=-1;return r;};
  const sourceJoints=Object.fromEntries(REFERENCE_JOINT_NAMES.map((name,index)=>[name,map(raw.joints[index])]));
  if(mirror)for(const part of['hip','knee','ankle','shoulder','elbow','wrist'])[sourceJoints['left_'+part],sourceJoints['right_'+part]]=[sourceJoints['right_'+part],sourceJoints['left_'+part]];
  const j=sourceJoints,pelvis=j.pelvis,chest=j.chest,arms={},feet={},hands={},elbows={},shoulders={};
  for(const [side,name]of[['L','left'],['R','right']]){
    const shoulder=j[name+'_shoulder'],elbow=j[name+'_elbow'],wrist=j[name+'_wrist'];
    shoulders[side]=[...shoulder];elbows[side]=[...elbow];hands[side]=[...wrist];
    arms[side]={shoulder:[...shoulder],elbow:[...elbow],wrist:[...wrist],pole:elbowPole(shoulder,elbow,wrist),upperLength:length(sub(elbow,shoulder)),lowerLength:length(sub(wrist,elbow))};
    const segment=raw.segments[(side==='L')!==mirror?6:10],bladeA=map(segment[0]),bladeB=map(segment[1]),blade=sub(bladeB,bladeA);
    feet[side]={position:[...j[name+'_ankle']],yaw:Math.atan2(blade[0],blade[2]),pitch:0,roll:0,contact:Math.min(bladeA[1],bladeB[1])<.03,kneePole:elbowPole(j[name+'_hip'],j[name+'_knee'],j[name+'_ankle'])};
  }
  const top=map(raw.segments[19][0]),bottom=map(raw.segments[19][1]),toe=map(raw.segments[20][1]),shoulderLine=sub(j.left_shoulder,j.right_shoulder),hipLine=sub(j.left_hip,j.right_hip),spine=sub(chest,pelvis),torsoLean=Math.atan2(spine[2],spine[1]),topHand=mirror?'R':'L',lowerHand=mirror?'L':'R';
  const weightProxy={pelvis:[...pelvis],supportCenter:j.left_ankle.map((v,i)=>(v+j.right_ankle[i])*.5),lateral:pelvis[0]-(j.left_ankle[0]+j.right_ankle[0])*.5,forward:pelvis[2]-(j.left_ankle[2]+j.right_ankle[2])*.5};
  const pelvisYaw=-Math.atan2(hipLine[2],hipLine[0]),shoulderYaw=-Math.atan2(shoulderLine[2],shoulderLine[0]),torsoYaw=Math.atan2(Math.sin(shoulderYaw-pelvisYaw),Math.cos(shoulderYaw-pelvisYaw));
  return{id,sourceTime:raw.time,source:'manual-3d-reference',provenance,interpolation:'rigid-stick/two-bone-elbows',mirrored:mirror,sourceJoints,root:[0,0,0],hipHeight:pelvis[1],hipShift:[pelvis[0],0,pelvis[2]],pelvisYaw,torsoLean,torsoYaw,headCounterLean:-torsoLean*.9,headYaw:0,lean:Math.atan2(spine[0],spine[1]),arms,hands,elbows,shoulders,feet,weightProxy,stick:{top,bottom,toe,length:length(sub(bottom,top)),topGripFraction:fraction(hands[topHand],top,bottom),lowerGripFraction:fraction(hands[lowerHand],top,bottom),topHand,lowerHand},puck:raw.puck?map(raw.puck):null};
}

/** Preview input only. Source puck points are authored, never simulated game physics. */
export function sampleReferenceMove(id,time,base={}){
  const metadata=info(id),pose=retargetReferenceMove(id,time,base);return referencePoseSample(metadata,pose,base);
}
export function referencePoseSample(metadata,pose,base={}){
  const id=metadata.id,x=Number.isFinite(base.x)?base.x:0,z=Number.isFinite(base.z)?base.z:0,heading=Number.isFinite(base.heading)?base.heading:0;
  const world=([lateral,y,forward])=>({x:x+forward*Math.cos(heading)+lateral*Math.sin(heading),y,z:z+forward*Math.sin(heading)-lateral*Math.cos(heading)}),puck={...world(pose.puck||pose.stick.toe),vx:0,vz:0,vy:0,held:false,authored:true,visible:Boolean(pose.puck)};
  return{...base,x,z,heading,vx:0,vz:0,ax:0,az:0,angularVelocity:0,goalie:false,action:null,actionTimer:0,shotPhase:null,skateDrive:0,skateBrake:0,sequencePhase:metadata.name,clipTime:pose.sourceTime,referenceMove:id,referencePose:pose,puck};
}
export const referenceMoveSampler=id=>(time,base)=>sampleReferenceMove(id,time,base);
