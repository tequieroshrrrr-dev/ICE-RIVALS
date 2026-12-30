import {retargetGoalieArchive,blendLiveGoalieArchive} from './goalie-archive.js';
import {GOALIE_POST_PLAY} from './goalie-post-play.js';
import {getGrip} from './handedness.js';
import {GOALIE_LEG_TARGETS as LEG,goalieKneePole} from './goalie-leg-targets.js';
import {goalieCatchVariant} from './goalie-catch-variants.js';
import {GOALIE_LATERAL_REACH,activeGoalieLateralReach} from './goalie-lateral-reach.js';
// Hockey goalkeeper targets in rig coordinates: +X anatomical left, +Z forward.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const finite=(x,f=0)=>Number.isFinite(x)?x:f;
const damp=(a,b,r,dt)=>mix(a,b,1-Math.exp(-r*dt));
const vmix=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));

// Calibrated against the scaled body and rigid skate sockets. The ready
// stance keeps the ankles below the shins rather than behind the pelvis.
// These are procedural targets, not captured athlete motion.
export const GOALIE_READY=Object.freeze({hipHeight:.90,hipBack:-.055,footHalfWidth:.26,footForward:.12});

export function mirrorGoaliePose(pose){
  const point=value=>value?[-value[0],value[1],value[2]]:value,rotation=value=>value?[value[0],-value[1],-value[2]]:value;
  const foot=source=>({...source,position:point(source.position),yaw:-source.yaw,roll:-source.roll,kneePole:point(source.kneePole)});
  return {...pose,mirrored:true,catcherHand:'R',blockerHand:'L',hands:{L:point(pose.hands.R),R:point(pose.hands.L)},feet:{L:foot(pose.feet.R),R:foot(pose.feet.L)},hipShift:point(pose.hipShift),root:point(pose.root),stickBottom:point(pose.stickBottom),torsoYaw:-pose.torsoYaw,headYaw:-pose.headYaw,lean:-pose.lean,catcherRotation:rotation(pose.catcherRotation),blockerRotation:rotation(pose.blockerRotation),...(Number.isFinite(pose.lateralReach)?{lateralReach:-pose.lateralReach}:{}),...(pose.postHug?{postHug:{...pose.postHug,side:-pose.postHug.side}}:{})};
}

export function createGoalieMotion(){
  let state;
  function reset(){state={phase:0,movement:0,motionSide:0,stickX:0,readiness:0,activation:0,drop:0,lateral:0,postSide:0,extensionL:0,extensionR:0,lowReach:0,height:.75,headYaw:0,headPitch:0,handL:[.37,1.07,.34],handR:[-.34,1.01,.35],kind:'butterfly'};}
  reset();
  function update(player={},delta=1/60){
    const mirror=getGrip({...player,goalie:true}).catcherHand==='R'?-1:1,finish=pose=>mirror<0?mirrorGoaliePose(pose):{...pose,catcherHand:'L',blockerHand:'R'};
    if(state.mirror!==mirror){reset();state.mirror=mirror;}
    if(player.archiveGoalieClip){const pose=retargetGoalieArchive(player.archiveGoalieClip,finite(player.archiveGoalieTime));if(pose)return finish(pose);}
    const dt=clamp(finite(delta),0,.10),holding=Boolean(player.saveCaught);
    const post=clamp(finite(player.goaliePostBlend),0,1);
    state.readiness=damp(state.readiness,holding?0:clamp(Math.max(finite(player.goalieReady),finite(player.drawSet)),0,1),10,dt);
    state.postSide=damp(state.postSide,finite(player.goaliePostLocalSide)*mirror,10,dt);
    const active=(player.action==='save'&&finite(player.actionTimer,.1)>0)||holding;
    const anticipation=active&&Boolean(player.saveAnticipating),weight=active?(anticipation?.48+.52*clamp(finite(player.goalieSaveCommit),0,1):1):0;
    // The chest/head follows the actual incoming puck, not the point where
    // that puck will reach the goalkeeper several frames later.
    const target=player.goalieIncoming&&player.lookTarget?player.lookTarget:active&&player.saveTarget?player.saveTarget:player.lookTarget;
    const px=finite(player.x),pz=finite(player.z),heading=finite(player.heading),dx=finite(target?.x,px)-px,dz=finite(target?.z,pz)-pz;
    const velocitySide=(finite(player.vx)*Math.sin(heading)-finite(player.vz)*Math.cos(heading))*mirror,speed=Math.hypot(finite(player.vx),finite(player.vz));
    state.movement=damp(state.movement,clamp(speed/1.8,0,1),10,dt);
    state.motionSide=damp(state.motionSide,clamp(velocitySide/1.5,-1,1),9,dt);
    state.phase=(state.phase+dt*(1.0+speed*.35)*state.movement)%1;
    const tx=(dx*Math.sin(heading)-dz*Math.cos(heading))*mirror,tz=dx*Math.cos(heading)+dz*Math.sin(heading);
    // Centre-line saves stay square. A tiny change in puck coordinates must
    // not flip the entire pelvis and both hands to the opposite side.
    const load=clamp((Math.abs(tx)-.018)/.262,0,1);
    const targetSide=target?Math.sign(tx)*load*load*(3-2*load):-finite(player.saveSide)*Math.cos(heading)*mirror;
    state.stickX=damp(state.stickX,clamp(tx*.04,-.15,.15),15,dt);
    if(active)state.kind=holding&&(player.saveType==='hold'||player.action!=='save')?'hold':['butterfly','pad','glove','blocker'].includes(player.saveType)?player.saveType:'butterfly';
    const height=clamp(finite(player.saveHeight,.65),.10,1.45),low=state.kind==='butterfly'||state.kind==='pad';
    state.activation=damp(state.activation,weight,active?24:5,dt);
    // The pelvis and both feet share one transition; there is no separate
    // pad-scale animation concealing a discontinuous leg pose.
    state.drop=damp(state.drop,low?weight:weight*.12,active?(state.drop<.30?6:9.5):6.5,dt);
    // Live simulation and collision coverage share this one transition.
    // Standalone/archive previews without engine state retain the local filter.
    if(Number.isFinite(player.goalieSaveDrop))state.drop=clamp(player.goalieSaveDrop,0,1);
    state.drop=Math.max(state.drop,post*.98);
    state.lateral=damp(state.lateral,active?clamp(targetSide,-1,1):0,12,dt);
    state.height=damp(state.height,height,20,dt);
    const headLimit=mix(.48,.75,post);
    state.headYaw=damp(state.headYaw,clamp(Math.atan2(tx,Math.max(.2,tz)),-headLimit,headLimit),10,dt);
    state.headPitch=damp(state.headPitch,clamp(-Math.atan2(finite(target?.y,.2)-1.2,Math.max(2,Math.hypot(dx,dz))),-.18,.22),10,dt);
    const a=state.activation,d=state.drop,ready=state.readiness*(1-post),setHip=GOALIE_READY.hipHeight-.115*ready,hipHeight=setHip+(LEG.dropHip-.02*post-setHip)*d;
    const left=[.37,1.07-.29*d-.075*ready*(1-d),.34+.035*ready],right=[-.34,1.01-.29*d-.075*ready*(1-d),.35+.035*ready];
    const saveDX=finite(player.saveTarget?.x,px)-px,saveDZ=finite(player.saveTarget?.z,pz)-pz;
    const saveX=(saveDX*Math.sin(heading)-saveDZ*Math.cos(heading))*mirror,saveZ=saveDX*Math.cos(heading)+saveDZ*Math.sin(heading);
    // Small low-side reach during a committed pad save. This modifies the
    // rendered pose only: reach cannot force a save or expand hit regions.
    const lowReachTarget=state.kind==='pad'&&active&&!anticipation?(1-post)*a*d*clamp((Math.abs(saveX)-.28)/.30,0,1):0;
    state.lowReach=damp(state.lowReach,lowReachTarget,lowReachTarget>state.lowReach?12:7,dt);
    let reachL=left,reachR=right;
    if(state.kind==='glove'){
      const preview=goalieCatchVariant(player.goalieCatchVariant);
      reachL=[clamp(player.saveTarget?saveX:.52,.34,.66),clamp(state.height,preview?.drop>.3?.42:.76,1.43),clamp(player.saveTarget?saveZ:.43,.32,.52)];
    }
    if(state.kind==='blocker')reachR=[clamp(player.saveTarget?saveX:-.48,-.66,-.30),clamp(state.height,.73,1.38),clamp(player.saveTarget?saveZ:.44,.32,.52)];
    if(state.kind==='hold'){reachL=[.20,clamp(finite(player.heldPuckHeight,.88),.65,1.18),.37];reachR=[-.24,.93,.34];}
    if(state.kind==='pad'){
      reachL=vmix(left,[.49+.035*state.lowReach,.73-.045*state.lowReach,.42],Math.max(0,state.lateral));
      reachR=vmix(right,[-.45-.035*state.lowReach,.69-.045*state.lowReach,.43],Math.max(0,-state.lateral));
    }
    let desiredL=vmix(left,reachL,a),desiredR=vmix(right,reachR,a);
    if(post>0&&!holding){
      const nearLeft=(1+state.postSide)*.5,nearRight=(1-state.postSide)*.5;
      const postL=[mix(.44,.39,nearLeft),mix(.98,.77,nearLeft),mix(.34,.29,nearLeft)],postR=[mix(-.36,-.30,nearRight),mix(.85,.67,nearRight),.42];
      // A high glove/blocker response can still override the low post guard.
      desiredL=vmix(desiredL,postL,post*(state.kind==='glove'&&active?1-a:1));
      desiredR=vmix(desiredR,postR,post*(state.kind==='blocker'&&active?1-a:1));
    }
    for(let i=0;i<3;i++){state.handL[i]=damp(state.handL[i],desiredL[i],active?26:9,dt);state.handR[i]=damp(state.handR[i],desiredR[i],active?26:9,dt);}
    const feet={};
    for(const [side,s]of [['L',1],['R',-1]]){
      const extension=state.kind==='pad'?Math.max(0,s*state.lateral)*.06*a*(1-post):0;
      // Filter a change of save side as well as the drop itself. A new
      // action kind must not move a skate 6 cm in one render frame.
      state[`extension${side}`]=damp(state[`extension${side}`],extension,14,dt);
      const travel=(1-d)*state.movement,stroke=Math.sin(2*Math.PI*(state.phase+(s>0?0:.5))),push=Math.max(0,stroke);
      const pole=goalieKneePole(side,d),postPole=[-s*d*.60,0,1];
      feet[side]={position:[s*(GOALIE_READY.footHalfWidth+.04*ready*(1-d)+.28*d+state[`extension${side}`]+.055*push*travel),.12,GOALIE_READY.footForward+(LEG.dropForward+.04*post-GOALIE_READY.footForward)*d+.025*stroke*travel],yaw:s*(.08+.035*ready*(1-d)+1.02*d)+state.motionSide*.23*travel,pitch:.04*d,roll:s*.25*d,contact:true,goalieDrop:d,kneePole:vmix(pole,postPole,post)};
      if(post>0){
        const near=(1+s*state.postSide)*.5,foot=feet[side];
        // The common drop already widens/retracts the feet. Add only the
        // asymmetric difference; blending a second full drop made the first
        // planted skate jump more than 10 cm on entry.
        foot.position[0]+=s*post*(GOALIE_POST_PLAY.farFootX-(GOALIE_READY.footHalfWidth+.28*.98)-near*(GOALIE_POST_PLAY.farFootX-GOALIE_POST_PLAY.nearFootX));
        foot.position[2]+=post*(-.14-(GOALIE_READY.footForward-.26*.98)+near*(GOALIE_POST_PLAY.nearFootZ+.14));
        foot.yaw+=s*post*(mix(1.10,.85,near)-(.08+1.02*.98));foot.roll+=s*post*(mix(.25,.11,near)-.25*.98);
      }
    }
    // Shift slightly toward the supporting skate as the other leg extends.
    // A committed save and a post seal retain their physical roots.
    const transfer=-.018*Math.sin(2*Math.PI*state.phase)*state.movement*(1-d)*(1-post)*(1-a);
    const result={mode:post>.25?(player.goaliePostTransition?'post-to-post':'rvh'):d>.5?(speed>.25?'knee-slide':'butterfly'):a>.2?state.kind:speed>.25?(speed>1.3?'t-push':'shuffle'):ready>.35?'set':'ready',movement:state.movement,readiness:ready,kind:state.kind,activation:a,drop:d,hipHeight,hipShift:[transfer+state.lateral*a*.045+state.postSide*post*.065,0,GOALIE_READY.hipBack-.015*d],
      torsoLean:.18+.10*ready*(1-d)+.08*d+.035*state.lowReach,torsoYaw:state.headYaw*.24,lean:-state.lateral*(a*.035+.055*state.lowReach),
      headCounterLean:-(.18+.10*ready*(1-d)+.08*d+.035*state.lowReach)*.92+state.headPitch,headYaw:state.headYaw,
      feet,hands:{L:[...state.handL],R:[...state.handR]},
      catcherRotation:[-.04-.08*a,state.headYaw*.3,-.12-.16*a],blockerRotation:[-.06,state.headYaw*.3,.08+.12*a],
      padFlare:0,stickBottom:[state.stickX,.038,.63]};
    if(post>0){
      result.lean-=state.postSide*post*.035;
      const jab=player.goalieStickTimer>0?Math.sin(Math.PI*clamp(1-player.goalieStickTimer/.24,0,1)):0;
      result.stickBottom=[mix(result.stickBottom[0],state.postSide*GOALIE_POST_PLAY.stickLateral,post),.038,mix(result.stickBottom[2],GOALIE_POST_PLAY.stickForward,post)+jab*.04];
      result.postHug={side:state.postSide,blend:post,transition:Boolean(player.goaliePostTransition),seal:Boolean(player.goaliePostSeal)};
      // The imported pack has no asymmetric RVH clip. Its wide butterfly
      // feet must not move the planted post leg. Fade its upper-body detail
      // through entry instead of dropping those offsets on the first RVH frame.
      const offsets=state.archiveOffsets;
      if(offsets){
        const fade=Math.exp(-12*dt);
        for(const side of ['L','R'])for(let i=0;i<3;i++){offsets[side][i]*=fade;offsets['foot'+side][i]*=fade;result.hands[side][i]+=offsets[side][i];}
        offsets.torso*=fade;result.torsoLean+=offsets.torso;result.headCounterLean-=offsets.torso*.9;
      }
      return finish(result);
    }
    // Archive sketches add hand/torso detail first. Engine-owned lateral reach
    // then fixes the two ankle targets so that sketch offsets cannot change
    // the physical extension or pull the supporting pad away from the ice.
    const physicalReach=activeGoalieLateralReach(player),reach=physicalReach*mirror;
    const phase=['load','push','reach','recover'].includes(player.goalieLateralPhase)?player.goalieLateralPhase:reach!==0?'reach':'idle';
    const lateralSave=!holding&&post===0&&d>.65&&low&&(reach!==0||phase==='load');
    const ankleTargets=lateralSave?Object.fromEntries(Object.entries(result.feet).map(([side,foot])=>[side,[...foot.position]])):null;
    blendLiveGoalieArchive(result,player,dt,state);
    if(lateralSave){
      const magnitude=Math.abs(reach);
      for(const [side,s]of [['L',1],['R',-1]]){
        const foot=result.feet[side];foot.position=ankleTargets[side];
        // Replace the old cosmetic six-centimetre pad reach. The opposite
        // leg keeps its butterfly ankle while the near leg extends rigidly.
        foot.position[0]-=s*state[`extension${side}`]*magnitude;
        foot.position[0]+=s*GOALIE_LATERAL_REACH.maxExtension*Math.max(0,s*reach);
      }
      result.hipHeight-=.01*magnitude;
      result.hipShift[0]=result.hipShift[0]*(1-magnitude)-.02*reach;
      result.lean=mix(result.lean,-Math.sign(reach||1)*.095,magnitude);
      result.torsoLean+=.05*magnitude;result.headCounterLean-=.05*.92*magnitude;
      result.lateralReach=reach;result.lateralPhase=phase;
      result.mode=phase==='reach'?'low-pad-reach':'low-pad-'+phase;
    }
    return finish(result);
  }
  return {reset,update};
}
