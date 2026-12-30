import {RINK} from './rink.js';
import {getGrip} from './handedness.js';

// Shared by the physical route and the actual roster bench meshes. The front
// row faces +Z, over the north boards; skaters pass it travelling +X on the ice.
export const BENCH_LAYOUT=Object.freeze({RUS:Object.freeze({x:-8,z:-RINK.halfWidth-1.25}),CAN:Object.freeze({x:8,z:-RINK.halfWidth-1.25}),gateZ:-RINK.halfWidth+.55,seatHeight:.58,spacing:.78,columns:11});
export const GOAL_CELEBRATION=Object.freeze({railZ:-RINK.halfWidth+.58,contactY:1.14,palmForward:1.03,palmSide:.22,palmSeparation:.068,movingPalmAlong:.025,movingPalmLift:.028,contactPullback:.10,playerBaseY:.015,railSpeed:2.9,approachSpeed:8.2,spacing:1.25,raiseSeconds:1.4});
export const benchFistHand=player=>(player?.goalie||player?.position==='G')?getGrip(player).blockerHand:'L';
export const benchFistPalm=player=>[(benchFistHand(player)==='L'?1:-1)*GOAL_CELEBRATION.palmSide,GOAL_CELEBRATION.contactY,GOAL_CELEBRATION.palmForward];

export function celebrationBenchSeats(state,team,roster=[]){
  const active=new Set((state.players||[]).map(p=>p.id)),unavailable=new Set([...(state.penalties||[]).map(p=>p.playerId),...(state.penaltyTransit||[]).map(p=>p.playerId)]);
  const available=(roster.length?roster:state.bench||[]).filter(p=>p.team===team&&!active.has(p.id)&&!unavailable.has(p.id));
  const layout=BENCH_LAYOUT[team];if(!layout)return [];
  return available.slice(0,BENCH_LAYOUT.columns).map((player,column)=>{
    const x=layout.x+(column-5)*BENCH_LAYOUT.spacing,palm=benchFistPalm(player);
    // Padded knuckles meet between two palm centres; putting both origins at
    // one point would drive the fists through each other and overextend arms.
    return {playerId:player.id,team,column,x,z:layout.z,hand:benchFistHand(player),benchPalm:{x:x+palm[0],y:palm[1],z:layout.z+palm[2]},contact:{x:x+palm[0]+GOAL_CELEBRATION.movingPalmAlong,y:palm[1]+GOAL_CELEBRATION.movingPalmLift,z:layout.z+palm[2]+GOAL_CELEBRATION.palmSeparation}};
  });
}
