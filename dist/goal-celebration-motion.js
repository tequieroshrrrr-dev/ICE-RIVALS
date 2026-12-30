import {getGrip} from './handedness.js';
import {GOAL_CELEBRATION} from './goal-celebration-layout.js';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));

/** Preserve the live skating legs. Only the goal's torso, fists and carried
 * rigid stick are changed; renderer still solves the real bones and gloves. */
export function withGoalCelebrationPose(base,player){
  const c=player?.celebration;if(!base||!c?.active||player.goalie)return base;
  const raise=clamp(c.raiseWeight||0),fist=clamp(c.fistWeight||0),heading=player.heading||0;
  // Leave a little elbow flexion at the apex while the skating wrist
  // turns into its upright carry. The right fist and stick share this point.
  const raisedY=1.89,open=c.hug?.open||0,squeeze=c.hug?.squeeze||0;
  const rightTop=getGrip(player).topHand==='R';
  const hug=c.hug,settle= -.013*Math.sin(Math.PI*(hug?.hold||0))**2;
  const ready=rightTop?1.52:mix(1.20,1.52,c.hug?clamp(1-c.hug.release):0);
  const right=blend(blend([-.20,ready,.31],[-.43,raisedY,.12],raise),[-.53,1.57,.015],open);
  right[1]+=settle;
  // Keep the authored stick upright through the arm raise and recovery. A
  // blade-overhead inversion crossed the palm-frame singularity mid-return.
  const axis=[0,1,0],fraction=rightTop?.04:.28,top=right.map((v,i)=>v+axis[i]*1.55*fraction),bottom=top.map((v,i)=>v-axis[i]*1.55);
  let left=blend([.26,1.12,.28],[.46,raisedY,.13],raise);
  if(open){
    // The partner's shoulder rises under the padding as the triangle closes.
    // A linear interpolation cut through the sleeve immediately before and
    // after the hold. Approach over the shoulder cap and withdraw in reverse.
    const lift=.74*(1-squeeze)*squeeze**8;
    const pat=hug.pat||0;
    left=blend(left,blend([.61,1.70,.28],[.484,1.583,.478],squeeze),open);
    left[1]+=lift+settle+.034*pat;
    left[2]-=.008*pat;
  }
  if(c.contactTarget&&fist>0){
    const dx=c.contactTarget.x-player.x,u=clamp(Math.abs(dx)/.36),pullback=u*u*(3-2*u)*GOAL_CELEBRATION.contactPullback,dz=c.contactTarget.z+pullback-player.z;
    // The moving fist stays beside the skater as each seated fist passes it.
    // Locking it to the nearest seat jumped a whole seat spacing at handoff.
    const target=[-dz*Math.cos(heading),c.contactTarget.y-GOAL_CELEBRATION.playerBaseY,dz*Math.sin(heading)];
    target[2]=clamp(target[2],-.42,.42);left=blend(left,target,fist);
  }
  // Straighten during the salute. Full skating bank can shift a shoulder
  // half a metre from the upright stick, beyond the actual arm's reach.
  // The approach blends back to its original lean before a bench contact.
  const upright=Math.max(raise,fist,open),bank=(base.lean||0)*(1-upright);
  const posture=open?{hipShift:blend(base.hipShift||[0,0,0],[0,0,0],open),pelvisYaw:mix(base.pelvisYaw||0,0,open),headYaw:mix(base.headYaw||0,mix(.42,.30,squeeze)*(hug.look??1),open)}:{};
  if(open&&base.feet){
    posture.feet={};
    for(const side of ['L','R']){
      const foot=base.feet[side],s=side==='L'?1:-1;
      posture.feet[side]={...foot,position:blend(foot.position,[s*.17,foot.position[1],-.03],open),yaw:mix(foot.yaw,s*.08,open)};
    }
  }
  return {...base,...posture,lean:mix(bank,-.085,fist),hipHeight:mix(base.hipHeight,.88,upright)+settle,torsoLean:mix(base.torsoLean,.12+.12*squeeze,upright),headCounterLean:-.12+.09*(hug?.nod||0),torsoYaw:mix((base.torsoYaw||0)*(1-open),-.10,fist),
    arms:{L:{releaseWeight:1,palmTarget:left,shaftAxis:[-.11*squeeze,1,.18*squeeze],curl:.92,pole:[1,-.35,-.1],phase:raise?'goal-raise':'bench-fist'},R:{releaseWeight:1,palmTarget:right,curl:.88,pole:[-1,-.3,-.15],phase:'goal-stick'}},
    stick:{...base.stick,top,bottom,blade:[...bottom],topGripFraction:.04,lowerGripFraction:.28,shaftLength:1.55,bladeLift:Math.max(0,bottom[1]-.038)},celebration:{raise,fist,benchPlayerId:c.benchPlayerId},mode:raise>.01?'goal-raise':fist>.01?'bench-fist':base.mode};
}
