import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {TARGETS,recordPuckPoint} from './target-practice.js';

export const SHOOTOUT_SECONDS=15;
export const SHOOTOUT_RESULT_SECONDS=2.2;

export function startShootout(engine,{shooterId,goalieId,shootoutAutoplay=false,mode='shootout'}={}){
  const s=engine.state,team=s.playerTeam,opponent=team==='RUS'?'CAN':'RUS';
  const shooter=engine.allPlayers.find(p=>p.id===shooterId&&p.team===team&&!p.goalie)||engine.allPlayers.find(p=>p.team===team&&!p.goalie);
  const goalie=engine.allPlayers.find(p=>p.id===goalieId&&p.team===opponent&&p.goalie)||engine.allPlayers.find(p=>p.team===opponent&&p.goalie);
  if(!shooter||!goalie)throw Error('Для буллитов нужны нападающий и вратарь соперника');
  s.mode='shootout';engine.clockScale=1;
  s.shootout={shooterId:shooter.id,goalieId:goalie.id,autoplay:mode==='targets'?false:!!shootoutAutoplay,targetPractice:mode==='targets',targetsHit:[],selectedTarget:null,aimZ:0,aimY:.60,totalShots:0,targetStats:TARGETS.map(()=>({shots:0,hits:0})),currentShot:null,lastShot:null,trajectory:[],attempt:1,completed:0,goals:0,saves:0,misses:0,history:[]};
  resetShootoutAttempt(engine);
}

export function resetShootoutAttempt(engine){
  const s=engine.state,practice=s.shootout;if(!practice)return false;
  const shooter=engine.player(practice.shooterId),goalie=engine.player(practice.goalieId),dir=s.attack[s.playerTeam],goalX=dir*RINK.goalLineX;
  engine.cancelAllActions();engine.requireShotRelease=true;engine.charge=0;engine.pendingActions.clear();
  for(const p of [shooter,goalie])Object.assign(p,{vx:0,vz:0,stun:0,cooldown:0,action:'idle',actionTimer:0,actionDuration:0,actionContact:0,actionReleased:false,shotCharge:0,receiveTimer:0,stamina:1,possessionTime:0,lineChangeId:null,benchVaultUntil:0});
  Object.assign(shooter,{x:goalX-dir*(practice.targetPractice?5:16),z:0,heading:dir===1?0:Math.PI,gazeYaw:dir===1?0:Math.PI,actionAimHeading:dir===1?0:Math.PI});
  shooter.skateDrive=0;shooter.skateBrake=0;engine.skatingStates.reset(shooter);
  Object.assign(goalie,{x:goalX-dir*.85,z:0,heading:dir===1?Math.PI:0,saveCaught:false,saveAnticipating:false,saveType:null,saveTarget:null,saveSide:0,saveHeight:.65,heldPuckHeight:0,heldPuckSide:0,lookTarget:null,freezeRemaining:0,goalieReady:0,goalieSet:0,goalieShotCue:false,goalieSaveCommit:0,goalieSaveDrop:0,goalieIncoming:null,goaliePostBlend:0,goaliePostSide:0,goaliePostLocalSide:0,goaliePostTransition:false,goaliePostSeal:false,goaliePostTarget:null,goalieStickTimer:0});
  engine.goaliePredictionCache?.clear();
  engine.goalieGoalReaction=null;goalie.goalieLastSeen=null;goalie.goalieLastSeenAt=undefined;
  Object.assign(s,{players:practice.targetPractice?[shooter]:[shooter,goalie],bench:[],phase:'playing',phaseTimer:0,controlledId:shooter.id,timeLeft:SHOOTOUT_SECONDS,goaliePossession:null,shotPower:0,shotFeedback:null,delayedOffside:null,penalties:[],lineChanges:[]});
  if(s.faceoff)s.faceoff.active=false;
  Object.assign(s.puck,stickContactWorld(shooter),{owner:shooter.id,vx:0,vz:0,vy:0,goalNet:null});
  Object.assign(practice,{attempt:practice.completed+1,phase:'active',result:null,resultText:'',resultTimer:0,shotReleased:false,poseRevision:(practice.poseRevision||0)+1});
  engine.lastTouch=shooter.id;engine.lastShooter=null;engine.shotTeam=null;engine.receptionTeam=null;engine.shotAge=0;engine.receiveLock=0;engine.icing=null;engine.offsideShotTeam=null;
  engine.emit('shootout-ready',practice.targetPractice?'Наведите прицел и бросайте':'Буллит: сближайтесь с вратарём и бросайте',s.playerTeam);
  return true;
}

export function completeShootoutAttempt(engine,result,text){
  const s=engine.state,p=s.shootout;if(!p||p.phase!=='active')return false;
  p.phase='result';p.result=result;p.resultText=text||({goal:'ГОЛ',save:'СЕЙВ',miss:'МИМО'}[result]);p.resultTimer=SHOOTOUT_RESULT_SECONDS;p.completed++;
  if(p.targetPractice&&p.currentShot&&!p.currentShot.recorded){const shot=p.currentShot;shot.recorded=true;shot.hit=Number.isInteger(shot.aimId)&&shot.aimId===shot.hitId;if(shot.hit)p.targetStats[shot.aimId].hits++;p.lastShot={...shot};}
  p[result==='goal'?'goals':result==='save'?'saves':'misses']++;
  p.history.push({attempt:p.attempt,result,shooterId:p.shooterId,goalieId:p.goalieId});if(p.history.length>20)p.history.shift();
  engine.cancelAllActions();engine.requireShotRelease=true;s.shotPower=0;
  for(const player of s.players)if(!player.goalie){player.skateDrive=0;player.skateBrake=0;engine.skatingStates.reset(player);}
  return true;
}

export function updateShootoutAttempt(engine){
  const s=engine.state,p=s.shootout;if(!p||p.phase!=='active')return;
  const dir=s.attack[s.playerTeam],goalX=dir*RINK.goalLineX,q=s.puck;
  let text=null;
  if(s.timeLeft<=0)text='ВРЕМЯ ПОПЫТКИ ИСТЕКЛО';
  else if(p.shotReleased&&(q.x-goalX)*dir>.25)text='МИМО ВОРОТ';
  else if(p.shotReleased&&engine.shotAge>.35&&(Math.hypot(q.vx,q.vz)<.3||q.owner===p.shooterId))text='ПОПЫТКА ЗАВЕРШЕНА';
  else if(!q.owner&&Math.abs(q.z)>RINK.halfWidth-.2)text='ШАЙБА УШЛА К БОРТУ';
  if(text){completeShootoutAttempt(engine,'miss',text);engine.emit('shootout-miss',text,s.playerTeam);}
}

export function advanceShootoutResult(engine,dt){
  const s=engine.state,p=s.shootout;engine.elapsed+=dt;
  for(const player of s.players){player.actionTimer=Math.max(0,player.actionTimer-dt);if(!player.actionTimer&&!player.saveCaught)player.action='idle';player.vx*=Math.exp(-8*dt);player.vz*=Math.exp(-8*dt);if(!player.goalie)engine.skatingStates.update(player,dt,{enabled:false});}
  engine.updateGoalieGoalReaction();
  const goalie=engine.player(p.goalieId);if(goalie.saveCaught&&!goalie.actionTimer){goalie.saveType='hold';goalie.action='save';}goalie.goaliePostBlend=(goalie.goaliePostBlend||0)*Math.exp(-6*dt);engine.updateGoalieCoverage(goalie,dt);
  // Keep the real rebound moving during the short result interval. Scoring and
  // input are locked, so a second contact cannot create another attempt/goal.
  engine.shotAge+=dt;engine.updatePuck(dt);recordPuckPoint(p,s.puck);
  p.resultTimer=Math.max(0,p.resultTimer-dt);if(!p.resultTimer){if(p.targetPractice&&p.targetsHit.length===TARGETS.length){p.phase='complete';p.resultText='ВСЕ МИШЕНИ ПОРАЖЕНЫ';}else resetShootoutAttempt(engine);}
}

export function shootoutCamera(state,mode='shootout-behind',aspect=1.7){
  const p=state?.shootout;if(!p)return null;
  const shooter=state.players.find(a=>a.id===p.shooterId),goalie=state.players.find(a=>a.id===p.goalieId)||(p.targetPractice?{x:state.attack[state.playerTeam]*RINK.goalLineX,z:0}:null);if(!shooter||!goalie)return null;
  const dir=state.attack[state.playerTeam],distance=Math.abs(goalie.x-shooter.x),middle=(goalie.x+shooter.x)*.5,narrow=Math.max(1,1.35/Math.max(.5,aspect));
  if(mode==='shootout-goal')return {position:[dir*(RINK.goalLineX+.25),4.2*narrow,1.3*narrow],target:[dir*(RINK.goalLineX+.55),.15,0],fov:40};
  if(mode==='shootout-player'){
    const forward=[Math.cos(shooter.heading),Math.sin(shooter.heading)],left=[forward[1],-forward[0]],zoom=Math.max(1,.85/Math.max(.5,aspect));
    return {position:[shooter.x+(forward[0]*1.7+left[0]*.35)*zoom,1.66,shooter.z+(forward[1]*1.7+left[1]*.35)*zoom],target:[shooter.x,1.38,shooter.z],fov:35};
  }
  if(mode==='shootout-side')return {position:[middle,4.3*narrow,Math.max(8,distance*.95)*narrow],target:[middle,1,(shooter.z+goalie.z)*.25],fov:46};
  return {position:[shooter.x-dir*6*narrow,3.6*narrow,shooter.z+dir*2.4],target:[goalie.x,1,goalie.z],fov:46};
}
