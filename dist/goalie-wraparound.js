import {HockeyEngine} from './engine.js';
import {FixedStepClock} from './fixed-step-clock.js';
import {TEAMS} from './data.js';
import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {createGoalieMotion} from './goalie-motion.js';

export const GOALIE_WRAPAROUND_DURATION=10;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const copy=value=>structuredClone(value);
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

/**
 * An isolated two-player drill through the unmodified match update. Only the
 * initial scene is placed: the carrier then skates using ordinary move inputs,
 * retains the puck on his real blade, and requests a normally scheduled shot.
 * Waypoints describe user steering, not player or puck animation coordinates.
 */
export function runGoalieWraparound({goalieTeam='RUS',startSide=1,catchingHand='L',displayFps=60,seed=7,duration=GOALIE_WRAPAROUND_DURATION}={}){
  goalieTeam=goalieTeam==='CAN'?'CAN':'RUS';startSide=startSide<0?-1:1;
  catchingHand=catchingHand==='R'?'R':'L';
  if(!Number.isFinite(displayFps)||displayFps<=0)throw new RangeError('displayFps must be positive');
  if(!Number.isFinite(duration)||duration<=0)throw new RangeError('duration must be positive');
  const attackingTeam=goalieTeam==='RUS'?'CAN':'RUS';
  const engine=new HockeyEngine({rosters:TEAMS,playerTeam:attackingTeam,seed});
  const state=engine.state,carrier=engine.allPlayers.find(p=>p.team===attackingTeam&&!p.goalie),goalie=engine.allPlayers.find(p=>p.team===goalieTeam&&p.goalie);
  const dir=state.attack[goalieTeam],goalX=-dir*RINK.goalLineX,baseHeading=dir===1?0:Math.PI;
  Object.assign(carrier,{x:goalX+dir*5,z:startSide*3.2,vx:0,vz:0,heading:baseHeading+Math.PI,stamina:1});
  Object.assign(goalie,{x:goalX+dir*1.1,z:0,vx:0,vz:0,heading:baseHeading,shootsCatches:catchingHand});
  state.players=[carrier,goalie];state.controlledId=carrier.id;state.phase='playing';state.phaseTimer=0;state.faceoff.active=false;
  Object.assign(state.puck,stickContactWorld(carrier),{owner:carrier.id,vx:0,vz:0,vy:0});engine.lastTouch=carrier.id;
  const waypoints=[[-2.5,startSide*3.2],[-2.5,-startSide*3.2],[4.2,-startSide*3.2]];
  const clock=new FixedStepClock(),motion=createGoalieMotion(),frames=[],events=[],sealedSides=new Set(),poseModes=new Set();
  const metrics={steps:0,requestedShot:false,shotRequestedAt:null,shotReleasedAt:null,firstResolution:null,lostPossession:null,minGoalieDepth:Infinity,maxGoalieStep:0,maxGoalieTurn:0,maxFootStep:0,maxCarrierStep:0,minFrontFacing:1};
  let stage=0,previousPose=null;
  const describeStage=()=>!metrics.requestedShot?['approach-first-post','cross-behind-net','emerge-opposite-post'][stage]:metrics.shotReleasedAt===null?'shot-preparation':'shot-flight';
  const snapshot=()=>({time:engine.elapsed,goalie:copy(goalie),carrier:copy(carrier),puck:copy(state.puck),stage:describeStage(),phase:state.phase,score:{...state.score},event:state.event?copy(state.event):null,goalieDefenseDir:dir});
  const emit=engine.emit.bind(engine);
  engine.emit=(type,...args)=>{
    const event={type,time:engine.elapsed,owner:state.puck.owner,puckSpeed:Math.hypot(state.puck.vx,state.puck.vz),puckDepth:(state.puck.x-goalX)*dir,puckZ:state.puck.z,goalieDepth:(goalie.x-goalX)*dir,goalieZ:goalie.z,goaliePostSide:goalie.goaliePostSide,goaliePostBlend:goalie.goaliePostBlend,goalieSightReason:goalie.goalieSightReason,goalieSaveDrop:goalie.goalieSaveDrop,saveAnticipating:goalie.saveAnticipating};
    events.push(event);
    if(type==='shot')metrics.shotReleasedAt=engine.elapsed;
    if(metrics.shotReleasedAt!==null&&metrics.firstResolution===null&&['save','goal','post'].includes(type))metrics.firstResolution=event;
    return emit(type,...args);
  };
  frames.push(snapshot());
  const totalSteps=Math.round(duration/clock.step);
  const advance=dt=>{
    if(metrics.steps>=totalSteps)return;
    let moveX=0,moveZ=0;
    if(!metrics.requestedShot&&state.phase==='playing'){
      const [depth,z]=waypoints[stage],dx=goalX+dir*depth-carrier.x,dz=z-carrier.z,distance=Math.hypot(dx,dz);
      if(distance<.35){
        if(stage<waypoints.length-1)stage++;
        else if(engine.executeShot(carrier,.55,0,false,'shoot',{height:.2})){
          metrics.requestedShot=true;metrics.shotRequestedAt=engine.elapsed;
        }
      }else{
        const desiredSpeed=Math.min(2.8,distance*2);
        moveX=dx/distance*desiredSpeed/6.6;moveZ=dz/distance*desiredSpeed/6.6;
      }
    }
    const before={gx:goalie.x,gz:goalie.z,heading:goalie.heading,cx:carrier.x,cz:carrier.z,phase:state.phase};
    engine.update(dt,{moveX,moveZ});
    const pose=motion.update(goalie,dt);poseModes.add(pose.mode);
    if(goalie.goaliePostSeal)sealedSides.add(goalie.goaliePostSide);
    if(state.puck.owner!==carrier.id&&!metrics.requestedShot&&metrics.lostPossession===null)metrics.lostPossession={time:engine.elapsed,stage:describeStage(),owner:state.puck.owner};
    metrics.minGoalieDepth=Math.min(metrics.minGoalieDepth,(goalie.x-goalX)*dir);
    if(before.phase==='playing'&&state.phase==='playing'){
      metrics.maxGoalieStep=Math.max(metrics.maxGoalieStep,Math.hypot(goalie.x-before.gx,goalie.z-before.gz));
      metrics.maxGoalieTurn=Math.max(metrics.maxGoalieTurn,Math.abs(angle(goalie.heading,before.heading)));
      metrics.minFrontFacing=Math.min(metrics.minFrontFacing,Math.cos(goalie.heading)*dir);
    }
    metrics.maxCarrierStep=Math.max(metrics.maxCarrierStep,Math.hypot(carrier.x-before.cx,carrier.z-before.cz));
    if(previousPose)for(const side of ['L','R'])metrics.maxFootStep=Math.max(metrics.maxFootStep,Math.hypot(...pose.feet[side].position.map((value,i)=>value-previousPose.feet[side].position[i])));
    previousPose=pose;metrics.steps++;frames.push(snapshot());
  };
  while(metrics.steps<totalSteps)clock.advance(1/displayFps,advance);
  Object.assign(metrics,{sealedSides:[...sealedSides],poseModes:[...poseModes],shots:state.shots[attackingTeam],score:{...state.score}});
  return {frames,metrics,events,goalieTeam,attackingTeam,startSide,catchingHand,goalieDefenseDir:dir,goalX,duration:totalSteps*clock.step,source:'HockeyEngine.update · 90 Hz',scenario:'isolated-two-player-carrier-drill'};
}

const traces=new Map();
const goaliePoseFields=['x','z','vx','vz','heading','action','actionTimer','actionDuration','actionContact','saveType','saveSide','saveHeight','saveTarget','saveAnticipating','saveCaught','freezeRemaining','heldPuckHeight','heldPuckSide','lookTarget','goalieReady','goalieSet','goalieShotCue','goalieSaveCommit','goalieSaveDrop','goalieIncoming','goaliePostBlend','goaliePostSide','goaliePostLocalSide','goaliePostTransition','goaliePostSeal','goaliePostTarget','goalieThreat','goalieStickTimer','goalieScreened','goalieScreenedBy','goalieSightReason','goalieLateralReach','goalieLateralHold','goalieLateralPhase'];
const phaseText={
  'approach-first-post':'Нападающий ведёт шайбу к первой штанге',
  'cross-behind-net':'Ведение за воротами · переход ко второй штанге',
  'emerge-opposite-post':'Выход из-за ворот · вратарь возвращается в стойку',
  'shot-preparation':'Настоящий бросок · подготовка и контакт крюка',
  'shot-flight':'Настоящий полёт шайбы · реакция и контакт',
};
function interpolate(a,b,t){
  const result=copy(a);
  for(const key of ['x','z','y','vx','vz','vy','goaliePostBlend','goalieSaveDrop','goalieReady','goalieSet','goalieLateralReach','goalieLateralHold','actionTimer'])if(Number.isFinite(a[key])&&Number.isFinite(b[key]))result[key]=a[key]+(b[key]-a[key])*t;
  if(Number.isFinite(a.heading)&&Number.isFinite(b.heading))result.heading=a.heading+angle(b.heading,a.heading)*t;
  return result;
}

/** Absolute, repeatable samples for the viewer; both participants are recorded. */
export function sampleGoalieWraparoundSequence(time,base={},options={}){
  const goalieTeam=base.team==='CAN'?'CAN':'RUS',startSide=options.startSide<0?-1:1,catchingHand=base.shootsCatches==='R'?'R':'L',key=[goalieTeam,startSide,catchingHand].join('|');
  let trace=traces.get(key);
  if(!trace){trace=runGoalieWraparound({goalieTeam,startSide,catchingHand});traces.set(key,trace);}
  const position=clamp(Number(time)||0,0,trace.duration)*90,index=Math.min(trace.frames.length-1,Math.floor(position)),a=trace.frames[index],b=trace.frames[Math.min(trace.frames.length-1,index+1)],fraction=position-index;
  const goalie=interpolate(a.goalie,b.goalie,fraction),carrier=interpolate(a.carrier,b.carrier,fraction),puck=interpolate(a.puck,b.puck,fraction);
  const drivers=Object.fromEntries(goaliePoseFields.filter(key=>goalie[key]!==undefined).map(key=>[key,goalie[key]]));
  return {...base,...drivers,team:goalieTeam,shootsCatches:catchingHand,goalie:true,carrier,puck:{...puck,held:puck.owner===goalie.id},shotPhase:null,sequencePhase:phaseText[a.stage],goalieDefenseDir:trace.goalieDefenseDir,
    goaliePreview:{source:trace.source,scenario:trace.scenario,puckMode:a.time<(trace.metrics.shotReleasedAt??Infinity)?'carrier-owned':'engine-free-puck',stage:a.stage,event:a.event?.type||null,goal:a.score[trace.attackingTeam]>0,shotReleased:a.time>=(trace.metrics.shotReleasedAt??Infinity),startSide,defendedTeam:goalieTeam,attackingTeam:trace.attackingTeam}};
}
