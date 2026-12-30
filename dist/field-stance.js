// Final skeleton-space stance, in metres. The simulation owns the root motion
// and the blade contact point. These offsets only affect the skater's body.
import {getGrip} from './handedness.js';

const carryActions=new Set(['idle','skate','glide','shoot','pass','windup','slapshot','deke']);
const clamp=x=>Math.min(1,Math.max(0,x));
function shotLoad(action){
  if(action?.type==='windup')return action.progress;
  if(action?.type==='slapshot')return clamp((1-action.progress)*2);
  return 0;
}
function handSpan(action,load){
  if(action?.type==='pass'||action?.type==='shoot'){
    const {elapsed,contactTime,duration}=action;
    const reach=elapsed<contactTime ? Math.sin(Math.PI/2*elapsed/contactTime)
      : clamp((duration-elapsed)/(duration-contactTime));
    return .43+(action.type==='pass' ? .03 : .063)*reach;
  }
  return .43+.076*load;
}
export function fitFieldStance(pose,player){
  if(!pose||player.goalie||player.referencePose||player.academyPose||player.nativeHandStudy||
    pose.celebration||player.celebration?.active||!carryActions.has(player.action||'idle'))return pose;
  const {sign,topHand}=getGrip(player),action=pose.action,load=shotLoad(action);
  const set=clamp(1-(pose.speed||0)/3)*(1-pose.turnWeight)*(1-pose.pivotWeight)*(1-pose.brakeWeight);
  const feet={};
  for(const [name,side] of [['L',1],['R',-1]]){
    const foot=pose.feet[name],position=[...foot.position];
    // Allow full travel for the pushing skate and preserve recovery lift.
    position[0]+=side*.13*set;
    position[2]-=side*sign*.092*set;
    feet[name]={...foot,position,yaw:foot.yaw+side*.14*set};
  }
  const stride=clamp((pose.speed||0)/6);
  const fold=.272-.121*stride-.09*load;
  const stick=pose.stick,top=[...stick.top],bottom=[...stick.bottom];
  // Remove sub-millimetre residual lift as the follow-through settles.
  // Leave the authored release timing and all airborne frames intact.
  if(!action&&stick.shotPhase==null&&Math.abs(bottom[1]-.038)<.001)bottom[1]=.038;
  const control=clamp((.55-stick.bottom[1])/.5);
  top[0]+=.056*sign*control;
  top[2]+=.086*control;
  // Draw the lower glove in slightly as the puck crosses to the reverse face.
  const drawIn=action ? 0 : .021*clamp((player.stickShift||0)/.68)*clamp((pose.speed||0)/3);
  const span=handSpan(action,load)-drawIn;
  const balance=(1-stride)*(1-pose.turnWeight)*(1-pose.pivotWeight)*(1-.24*pose.brakeWeight);
  const weight=.103*sign*balance*control;
  const reachTurn=clamp(-pose.lean*sign*3.1);
  // Counterbalance the outside shoulder when the blade is on the other
  // side of a turn. Keep the pelvis over the skates as the trunk tips.
  const hipShift=[...pose.hipShift];
  hipShift[0]-=.12*sign*reachTurn;
  return {...pose,feet,hipShift,hipHeight:pose.hipHeight-.09+.033*stride+.031*load,
    lean:pose.lean+weight+.122*sign*reachTurn,
    torsoYaw:pose.torsoYaw+.14*sign*control,
    torsoLean:pose.torsoLean+fold,headCounterLean:pose.headCounterLean-fold*.96,
    fieldGrip:{topHand,backhand:player.shotVariant==='backhand'},stick:{...stick,top,bottom,lowerGripFraction:stick.topGripFraction+span/stick.shaftLength}};
}

export function fieldElbowConstraint(stance,frame,side){
  const upper=side===stance.topHand;
  return {side:side==='L'?1:-1,minAcross:upper ? .235 : .18,maxHeight:frame.height-(upper ? .075 : .10)};
}

// Blend the last solved two-hand pose into the goal celebration. The right
// palm keeps contact as the full-length stick turns upright.
export function blendFieldRelease(h,pose,player){
  const key='field:lift',state=h.ikBendPlanes;
  if(!pose?.celebration){state.delete(key);return pose;}
  const elapsed=player.celebration.elapsed??0;
  if(h.pose?.fieldGrip&&h.gripPoints&&elapsed<.12&&h.armFramePoles.has('glove:R')){
    state.set(key,{start:h.pose,hands:h.gripPoints});
  }
  const entry=state.get(key);
  if(!entry)return pose;
  h.armUseContinuity=true;
  // Extend the knees as the player comes out of the skating crouch.
  pose.hipHeight+=.025*pose.celebration.raise;
  const phase=clamp(elapsed/.475),t=phase*phase*(3-2*phase);
  if(t===1)return pose;
  const {start,hands}=entry;
  const mix=(a,b)=>a+(b-a)*t,blend=(a,b)=>a.map((v,i)=>mix(v,b[i]));
  const axis=start.stick.top.map((v,i)=>mix((v-start.stick.bottom[i])/1.55,i===1?1:0));
  const len=Math.hypot(...axis);
  for(let i=0;i<3;i++)axis[i]/=len;
  for(const name of ['hipHeight','torsoYaw','torsoLean','headCounterLean','lean','pelvisYaw']){
    pose[name]=mix(start[name]||0,pose[name]||0);
  }
  pose.hipShift=blend(start.hipShift,pose.hipShift);
  for(const side of ['L','R']){
    const arm=pose.arms[side],foot=pose.feet[side];
    arm.palmTarget=blend(hands[side].toArray(),arm.palmTarget);
    // The low hand travels across the chest. Arc forward on the way up so
    // the wrist never folds against its own shoulder as the torso rises.
    if(side!==start.fieldGrip.topHand)arm.palmTarget[2]+=.42*t*(1-t)**2;
    arm.shaftAxis=axis;
    pose.feet[side]={...foot,position:blend(start.feet[side].position,foot.position),yaw:mix(start.feet[side].yaw,foot.yaw)};
  }
  const target=pose.arms.R.palmTarget;
  const fraction=start.fieldGrip.topHand==='R' ? .04 : mix(start.stick.lowerGripFraction,.28);
  const top=target.map((v,i)=>v+axis[i]*1.55*fraction),bottom=top.map((v,i)=>v-axis[i]*1.55);
  pose.stick={...pose.stick,top,bottom,blade:[...bottom]};
  return pose;
}
