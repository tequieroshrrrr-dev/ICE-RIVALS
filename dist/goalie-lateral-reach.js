import {RINK} from './rink.js';
import {GOALIE_POST_PLAY} from './goalie-post-play.js';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Metres and seconds shared by native pose targets and the finite pad contact.
// Reach is signed anatomical left; catching handedness never changes its side.
export const GOALIE_LATERAL_REACH=Object.freeze({
  maxExtension:.42,contactHeight:.28,normalRadius:.98,extendedRadius:1.25,
  observationSeconds:.08,movementThreshold:.35,holdSeconds:.34,
  growRate:4,returnRate:3,lowDrop:.65,lowTarget:.95,postEntryReach:.05,
});

export function activeGoalieLateralReach(player){
  if(!player||player.saveCaught||(player.goaliePostBlend||0)>0||!['butterfly','pad'].includes(player.saveType)||(player.goalieSaveDrop||0)<=GOALIE_LATERAL_REACH.lowDrop)return 0;
  return clamp(Number(player.goalieLateralReach)||0,-1,1);
}

export function goalieCollisionRadius(player){
  return Math.abs(activeGoalieLateralReach(player))>.001?GOALIE_LATERAL_REACH.extendedRadius:GOALIE_LATERAL_REACH.normalRadius;
}

/** Observe an owned blade, without inventing a future shot or moving a body. */
export function updateGoalieLateralReach(player,{puck,carrier,visible,dt,goalX,dir}){
  if(!(dt>0))return;
  const limits=GOALIE_LATERAL_REACH,previous=clamp(Number(player.goalieLateralReach)||0,-1,1);
  player.goalieLateralHold=Math.max(0,(player.goalieLateralHold||0)-dt);
  const depth=(puck.x-goalX)*dir,dx=puck.x-player.x,dz=puck.z-player.z;
  const forward=dx*Math.cos(player.heading)+dz*Math.sin(player.heading);
  const owned=carrier&&carrier.team!==player.team&&!carrier.goalie&&carrier.stun<=0;
  const postThreat=depth<GOALIE_POST_PLAY.engageDepth&&Math.abs(puck.z)>RINK.goalHalfWidth+.18&&Math.abs(puck.z)<4.5;
  const candidate=Boolean(owned&&visible&&!postThreat&&!player.saveCaught&&!(player.goaliePostBlend>0)&&['butterfly','pad'].includes(player.saveType)&&
    puck.y<limits.contactHeight&&depth>.4&&depth<5&&forward>.15&&Math.hypot(dx,dz)<4.5&&
    ((player.goalieSaveDrop||0)>limits.lowDrop||player.goalieLateralHold>0));
  const observed=player.goalieLateralObserved;
  let moving=false,target=0;
  if(candidate&&observed){
    // Owned puck velocity describes the carrier, including during a one-hand
    // sweep. Consecutive visible positions describe the actual moving blade.
    const speed=clamp((puck.z-observed.z)/dt,-9,9),rate=1-Math.exp(-18*dt);
    player.goalieLateralSpeed=(player.goalieLateralSpeed||0)+(speed-(player.goalieLateralSpeed||0))*rate;
    moving=Math.abs(player.goalieLateralSpeed)>limits.movementThreshold;
    player.goalieLateralRead=moving?(player.goalieLateralRead||0)+dt:Math.max(0,(player.goalieLateralRead||0)-dt*2);
    if(moving&&player.goalieLateralRead>=limits.observationSeconds){
      // The shooting-angle target can lag a changing blade while the already
      // planted pelvis pushes across. Keep this demand in the defended goal's
      // basis, then express its side in anatomical coordinates.
      const demand=-dir*(puck.z-player.z);
      target=Math.sign(demand)*clamp((Math.abs(demand)-.12)/.55,0,1);
      player.goalieLateralHold=limits.holdSeconds;
    }
  }else{
    player.goalieLateralRead=0;player.goalieLateralSpeed=0;
  }
  player.goalieLateralObserved=candidate?{x:puck.x,z:puck.z}:null;
  if(player.saveCaught||puck.y>=limits.contactHeight)player.goalieLateralHold=0;
  const growing=target*previous>=0&&Math.abs(target)>Math.abs(previous),rate=growing?limits.growRate:limits.returnRate;
  player.goalieLateralReach=previous+clamp(target-previous,-rate*dt,rate*dt);
  if(Math.abs(player.goalieLateralReach)<1e-6)player.goalieLateralReach=0;
  player.goalieLateralPhase=target?Math.abs(target-player.goalieLateralReach)>.08?'push':'reach':
    Math.abs(player.goalieLateralReach)>.001?'recover':candidate&&moving?'load':'idle';
}
