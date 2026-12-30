import {enabled} from './ir-motion.js';
import {pocket59} from './receive57.js';
import {sampleActionGesture} from './hockey-motion.js';
import {ACTION_TIMING} from './action-timing.js';
import {RINK} from './rink.js';
import {getGrip} from './handedness.js';
import {sampleOneHandDeke,sampleOneHandDekeRecovery,ONE_HAND_DEKE_DURATION} from './one-hand-deke.js';
export function stickContactWorld(player,{release=false}={}){
 const type=['shoot','slapshot','pass'].includes(player.action)?player.action:null,timing=ACTION_TIMING[type],elapsed=timing?Math.max(0,(player.actionDuration||timing.duration)-(player.actionTimer??timing.duration)):0,handed=getGrip(player).sign,heading=player.heading||0;
 let point=[-.72,.038,.90];
 if(type){const contact=player.actionContact??timing.release,t=release||type==='slapshot'?contact:elapsed,difference=heading-(player.actionAimHeading??heading);point=sampleActionGesture(type,t,{duration:player.actionDuration||timing.duration,contact,charge:player.shotCharge??player.shotPower??1,aim:handed*Math.atan2(Math.sin(difference),Math.cos(difference)),variant:player.shotVariant}).bottom;}
 if(player.action==='deke'){
  const duration=player.actionDuration||ONE_HAND_DEKE_DURATION,elapsed=Math.max(0,duration-(player.actionTimer??duration));
  point=sampleOneHandDeke(elapsed,{duration,entryShift:player.dekeStartShift??player.stickShift,exitShift:player.stickShift}).bottom;
 }
 if(player.dekeRecovery)point=sampleOneHandDekeRecovery(player.dekeRecovery).bottom;
 if(!type&&player.action!=='windup'&&player.action!=='deke'&&!player.dekeRecovery)point[0]+=Math.max(-.25,Math.min(.84,Number.isFinite(player.stickShift)?player.stickShift:0));
 if(enabled(player)&&!player.goalie){const [x,z]=pocket59(player,release);return {x:player.x+x*Math.sin(heading)+z*Math.cos(heading),z:player.z-x*Math.cos(heading)+z*Math.sin(heading),y:RINK.puckHalfHeight};}
 const x=point[0]*handed,z=point[2];return {x:player.x+x*Math.sin(heading)+z*Math.cos(heading),z:player.z-x*Math.cos(heading)+z*Math.sin(heading),y:RINK.puckHalfHeight};
}
