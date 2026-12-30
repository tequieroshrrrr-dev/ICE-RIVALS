import {HockeyEngine} from './engine.js';
import {FixedStepClock} from './fixed-step-clock.js';
import {TEAMS} from './data.js';
import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {getGrip} from './handedness.js';

export const GOALIE_LOW_DRAG_DURATION=3;
const clone=value=>structuredClone(value),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

/** An isolated drill starts after a prior low commitment, then uses live inputs. */
export function runGoalieLowDrag({goalieTeam='RUS',side=1,catchingHand='L',displayFps=60,mode='one-hand',duration=GOALIE_LOW_DRAG_DURATION,seed=7}={}){
  goalieTeam=goalieTeam==='CAN'?'CAN':'RUS';side=side<0?-1:1;catchingHand=catchingHand==='R'?'R':'L';
  if(!(Number.isFinite(displayFps)&&displayFps>0&&Number.isFinite(duration)&&duration>0))throw new RangeError('Positive finite displayFps and duration are required');
  const attackingTeam=goalieTeam==='RUS'?'CAN':'RUS',engine=new HockeyEngine({rosters:TEAMS,playerTeam:attackingTeam,seed}),state=engine.state;
  const goalie=engine.allPlayers.find(p=>p.goalie&&p.team===goalieTeam),carrier=engine.allPlayers.find(p=>!p.goalie&&p.team===attackingTeam),dir=state.attack[goalieTeam],goalX=-dir*RINK.goalLineX;
  const carrierHand=side*dir>0?'L':'R';
  Object.assign(goalie,{x:goalX+dir*.85,z:0,vx:0,vz:0,heading:dir===1?0:Math.PI,shootsCatches:catchingHand});
  // This is the explicit initial condition, not a simulated earlier save. The
  // goalie is already planted; no pose, velocity or position is reset afterward.
  engine.setGoalieSave(goalie,{x:goalX+dir*1.2,z:0,y:.1},false);goalie.goalieSaveDrop=1;
  Object.assign(carrier,{x:goalX+dir*3,z:0,vx:0,vz:0,heading:dir===1?Math.PI:0,shootsCatches:carrierHand,stick:{...carrier.stick,shootsCatches:carrierHand},stickShift:0});
  state.players=[goalie,carrier];state.controlledId=carrier.id;state.phase='playing';state.phaseTimer=0;state.faceoff.active=false;
  Object.assign(state.puck,stickContactWorld(carrier),{owner:carrier.id,vx:0,vz:0,vy:0});engine.lastTouch=carrier.id;
  const clock=new FixedStepClock(),frames=[],events=[],metrics={steps:0,dekeStarted:false,shotRequestedAt:null,shotReleasedAt:null,firstResolution:null,lostPossession:null,maxReach:0,maxReachStep:0,maxGoalieStep:0,maxGoalieSpeed:0,minDragDrop:1,maxObservedPuckSpeed:0,maxDeclaredPuckSpeed:0,firstPostAt:null,reachAtFirstPost:null};
  const postRoute=[[1.2,side*2.8],[-2.2,side*2.8]];let routeStage=0;
  const snapshot=()=>({time:engine.elapsed,goalie:clone(goalie),carrier:clone(carrier),puck:clone(state.puck),phase:state.phase,event:state.event?clone(state.event):null,score:{...state.score},stage:mode==='post-transition'&&engine.elapsed>=.67?'carry-to-post':metrics.shotRequestedAt===null?'owned-lateral-drag':metrics.shotReleasedAt===null?'shot-preparation':'shot-flight',goalieDefenseDir:dir});
  const emit=engine.emit.bind(engine);engine.emit=(type,...args)=>{
    const event={type,time:engine.elapsed,owner:state.puck.owner,puckSpeed:Math.hypot(state.puck.vx,state.puck.vz),reach:goalie.goalieLateralReach||0,drop:goalie.goalieSaveDrop,saveAnticipating:goalie.saveAnticipating};events.push(event);
    if(type==='shot')metrics.shotReleasedAt=engine.elapsed;
    if(metrics.shotReleasedAt!==null&&!metrics.firstResolution&&['save','goal','post'].includes(type))metrics.firstResolution=event;
    return emit(type,...args);
  };
  frames.push(snapshot());const total=Math.round(duration/clock.step);
  while(metrics.steps<total)clock.advance(1/displayFps,dt=>{
    if(metrics.steps>=total)return;
    if(mode!=='post-transition'&&engine.elapsed>=1.5&&metrics.shotRequestedAt===null&&engine.executeShot(carrier,.35,side*.4,false,'shoot',{height:.2}))metrics.shotRequestedAt=engine.elapsed;
    const before={x:goalie.x,z:goalie.z,reach:goalie.goalieLateralReach||0,puckZ:state.puck.z};
    let moveX=0,moveZ=mode==='skate'&&engine.elapsed<1.1?side*.22:0;
    if(mode==='post-transition'&&engine.elapsed>=.67){
      const [depth,z]=postRoute[routeStage],dx=goalX+dir*depth-carrier.x,dz=z-carrier.z,distance=Math.hypot(dx,dz);
      if(distance<.3&&routeStage<postRoute.length-1)routeStage++;
      else if(distance>.15){const speed=Math.min(2.4,distance*2);moveX=dx/distance*speed/6.6;moveZ=dz/distance*speed/6.6;}
    }
    engine.update(dt,{dekePressed:mode!=='skate'&&metrics.steps===0,moveX,moveZ});
    metrics.dekeStarted||=carrier.action==='deke';
    const reach=goalie.goalieLateralReach||0;metrics.maxReach=Math.max(metrics.maxReach,Math.abs(reach));metrics.maxReachStep=Math.max(metrics.maxReachStep,Math.abs(reach-before.reach));
    metrics.maxGoalieStep=Math.max(metrics.maxGoalieStep,Math.hypot(goalie.x-before.x,goalie.z-before.z));metrics.maxGoalieSpeed=Math.max(metrics.maxGoalieSpeed,Math.hypot(goalie.vx,goalie.vz));
    if(engine.elapsed>.65&&engine.elapsed<1.2)metrics.minDragDrop=Math.min(metrics.minDragDrop,goalie.goalieSaveDrop||0);
    if(state.puck.owner===carrier.id&&metrics.shotRequestedAt===null){metrics.maxObservedPuckSpeed=Math.max(metrics.maxObservedPuckSpeed,Math.abs(state.puck.z-before.puckZ)/dt);metrics.maxDeclaredPuckSpeed=Math.max(metrics.maxDeclaredPuckSpeed,Math.hypot(state.puck.vx,state.puck.vz));}
    if(metrics.shotRequestedAt===null&&state.puck.owner!==carrier.id)metrics.lostPossession??=engine.elapsed;
    if(metrics.firstPostAt===null&&(goalie.goaliePostBlend||0)>0){metrics.firstPostAt=engine.elapsed;metrics.reachAtFirstPost=Math.abs(reach);}
    metrics.steps++;frames.push(snapshot());
  });
  Object.assign(metrics,{shots:state.shots[attackingTeam],score:{...state.score},finalReach:goalie.goalieLateralReach||0});
  return {frames,metrics,events,goalieTeam,attackingTeam,side,catchingHand,carrierHand,mode,goalieDefenseDir:dir,goalX,duration:total*clock.step,source:'HockeyEngine.update · 90 Hz',scenario:'isolated-two-player-low-drag',initialCondition:'pre-existing-committed-low-save'};
}

/** Native steering into RVH after the same observed one-hand low reach. */
export function runGoalieLowDragToPost(options={}){
  return runGoalieLowDrag({...options,mode:'post-transition',duration:options.duration??4});
}

const traces=new Map();
export function sampleGoalieLowDragSequence(time,base={},options={}){
  const goalieTeam=base.team==='CAN'?'CAN':'RUS',catchingHand=getGrip({...base,goalie:true}).catcherHand,side=options.side<0?-1:1,mode=options.mode==='skate'?'skate':'one-hand',key=[goalieTeam,catchingHand,side,mode].join('|');
  let trace=traces.get(key);if(!trace){trace=runGoalieLowDrag({goalieTeam,catchingHand,side,mode});traces.set(key,trace);}
  const position=clamp(Number(time)||0,0,trace.duration)*90,index=Math.min(Math.floor(position),trace.frames.length-1),a=trace.frames[index],b=trace.frames[Math.min(index+1,trace.frames.length-1)],fraction=position-index;
  const interpolate=(a,b)=>{const p=clone(a);for(const key of ['x','z','y','vx','vz','vy','goalieLateralReach','goalieLateralHold','goalieSaveDrop','goaliePostBlend','actionTimer'])if(Number.isFinite(a[key])&&Number.isFinite(b[key]))p[key]=a[key]+(b[key]-a[key])*fraction;if(Number.isFinite(a.heading)&&Number.isFinite(b.heading))p.heading=a.heading+angle(b.heading,a.heading)*fraction;return p;};
  const goalie=interpolate(a.goalie,b.goalie),carrier=interpolate(a.carrier,b.carrier),puck=interpolate(a.puck,b.puck),identity={};
  for(const [key,value]of Object.entries(goalie))if(!['id','team','name','lastName','number','skills','stick','headPreset','heightCM','weightKG','shootsCatches'].includes(key))identity[key]=value;
  return {...base,...identity,team:goalieTeam,shootsCatches:catchingHand,goalie:true,carrier,puck:{...puck,held:puck.owner===goalie.id},shotPhase:null,goalieDefenseDir:trace.goalieDefenseDir,
    sequencePhase:a.stage==='owned-lateral-drag'?'Финт одной рукой · вратарь толкается и вытягивает щиток':a.stage==='shot-preparation'?'Возврат хвата · настоящий бросок':'Полёт шайбы · настоящий контакт',
    goaliePreview:{source:trace.source,scenario:trace.scenario,initialCondition:trace.initialCondition,stage:a.stage,puckMode:a.time<(trace.metrics.shotReleasedAt??Infinity)?'carrier-owned':'engine-free-puck',event:a.event?.type||null,goal:a.score[trace.attackingTeam]>0,shotReleased:a.time>=(trace.metrics.shotReleasedAt??Infinity),side}};
}
