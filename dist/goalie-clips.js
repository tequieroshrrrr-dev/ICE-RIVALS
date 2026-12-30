import {HockeyEngine} from './engine.js';
import {RINK} from './rink.js';
import {getGrip} from './handedness.js';
// Preview inputs for the existing goalkeeper controller and existing equipment.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function sampleGoalieSequence(time,base={}){const t=clamp(time,0,10);let z=0,vz=0,action=null,actionTimer=0,saveType='butterfly',phase='Стойка';
 if(t>=1&&t<3){const u=(t-1)/2;z=.65*smooth(u);vz=.65*6*u*(1-u)/2;phase='Боковое смещение и остановка';}else if(t>=3)z=.65;
 if(t>=3.2&&t<7.1){action='save';actionTimer=7.1-t;phase=t<4.5?'Опускание в баттерфляй':t<6.3?'Сдвиг на щитках':'Остановка внизу';if(t>=4.5){const u=clamp((t-4.5)/1.8);z=.65-.8*smooth(u);vz=t<6.3?-.8*6*u*(1-u)/1.8:0;}}
 if(t>=7.1){z=-.15;phase=t<8.7?'Подъём':'Возврат в стойку';}
 return {...base,goalie:true,x:0,z,vx:0,vz,heading:0,action,actionTimer,saveType,saveHeight:.12,saveSide:1,saveTarget:{x:4,y:.12,z},saveAnticipating:false,saveCaught:false,shotPhase:null,sequencePhase:phase,puck:{x:2,z:0,y:.0127,vx:0,vz:0,vy:0,held:false}};
}

const postTraces=new Map(),TRACE_FPS=90,POST_DURATION=10;
const goalieTraceFields=['x','z','vx','vz','heading','action','actionTimer','actionDuration','actionContact','saveType','saveSide','saveHeight','saveTarget','saveAnticipating','saveCaught','freezeRemaining','heldPuckHeight','heldPuckSide','lookTarget','goalieReady','goalieSet','goalieShotCue','goalieSaveCommit','goalieSaveDrop','goalieIncoming','goaliePostBlend','goaliePostSide','goaliePostLocalSide','goaliePostTransition','goaliePostSeal','goaliePostTarget','goalieThreat','goalieStickTimer'];
const recordGoalie=goalie=>Object.fromEntries(goalieTraceFields.filter(key=>goalie[key]!==undefined).map(key=>[key,goalie[key]&&typeof goalie[key]==='object'?{...goalie[key]}:goalie[key]]));
const lerp=(a,b,t)=>a+(b-a)*t;
function route(a,b,velocityA,velocityB,time,start,end){
  const span=end-start,u=clamp((time-start)/span),u2=u*u,u3=u2*u;
  const h=[2*u3-3*u2+1,u3-2*u2+u,-2*u3+3*u2,u3-u2],d=[6*u2-6*u,3*u2-4*u+1,-6*u2+6*u,3*u2-2*u];
  const value=(key,velocity)=>h[0]*a[key]+h[1]*span*velocityA[velocity]+h[2]*b[key]+h[3]*span*velocityB[velocity];
  const speed=(key,velocity)=>(d[0]*a[key]+d[1]*span*velocityA[velocity]+d[2]*b[key]+d[3]*span*velocityB[velocity])/span;
  return{x:value('x','vx'),z:value('z','vz'),vx:speed('x','vx'),vz:speed('z','vz'),y:RINK.puckHalfHeight,vy:0,owner:null};
}
function postStage(time){
  return time<.8?'Настоящий AI · стойка перед воротами':time<1.7?'Выход к ближней штанге':time<2.6?'RVH · закрыта первая штанга':time<4.4?'Перевод за воротами · от штанги к штанге':time<4.8?'RVH · закрыта вторая штанга':time<5.4?'Шайба направляется к лицевому борту':time<6.4?'Настоящий отскок от лицевого борта':time<7.4?'Выход шайбы перед воротами':time<8?'Возврат в стойку · корпус открыт в поле':'Контрольный бросок · настоящий контакт с вратарём';
}
function buildPostTrace(base){
  const team=base.team==='CAN'?'CAN':'RUS',opponent=team==='RUS'?'CAN':'RUS',rosters={};
  for(const country of ['RUS','CAN']){
    const players=Array.from({length:5},(_,i)=>({id:`post-preview-${country}-${i}`,name:'Preview skater',position:i<3?'C':'D',number:i+1}));
    players.push(country===team?{...base,id:base.id||'post-preview-goalie',position:'G',shootsCatches:getGrip({...base,goalie:true}).catcherHand}:{id:'post-preview-other-goalie',position:'G',number:1});rosters[country]={players};
  }
  const engine=new HockeyEngine({rosters,playerTeam:team,difficulty:'normal',seed:2026,periodSeconds:120});
  const state=engine.state,goalie=state.players.find(player=>player.team===team&&player.goalie),dir=state.attack[team],goalX=-dir*RINK.goalLineX;
  state.phase='playing';state.phaseTimer=0;state.controlledId=goalie.id;
  for(const [i,player]of state.players.entries())if(player!==goalie)Object.assign(player,{x:0,z:8+i*.1,vx:0,vz:0});
  Object.assign(goalie,{x:goalX+dir*1.1,z:0,heading:dir===1?0:Math.PI,vx:0,vz:0});
  const point=(depth,z)=>({x:goalX+dir*depth,z}),front=point(4,-.4),ready=point(4,0),behindA=point(-1.7,2),behindB=point(-1.7,-2),board=point(-(RINK.halfLength-RINK.goalLineX-.28),-2.8),zero={vx:0,vz:0};
  let boardEnd=null;
  const scripted=time=>{
    if(time<.8)return{...ready,...zero,y:RINK.puckHalfHeight,vy:0,owner:null};
    if(time<1.7)return route(ready,behindA,zero,zero,time,.8,1.7);
    if(time<2.6)return{...behindA,...zero,y:RINK.puckHalfHeight,vy:0,owner:null};
    if(time<4.4)return route(behindA,behindB,zero,zero,time,2.6,4.4);
    if(time<4.8)return{...behindB,...zero,y:RINK.puckHalfHeight,vy:0,owner:null};
    if(time<=5.4)return route(behindB,board,zero,{vx:-dir*8,vz:0},time,4.8,5.4);
    if(time<7.4&&boardEnd)return route(boardEnd,front,boardEnd,zero,time,6.4,7.4);
    return{...front,...zero,y:RINK.puckHalfHeight,vy:0,owner:null};
  };
  Object.assign(state.puck,scripted(0));engine.updateGoalie(goalie,0);
  const snapshot=time=>{
    const player=recordGoalie(goalie);
    return{...player,puck:{...state.puck,held:false},sequencePhase:postStage(time),goalieDefenseDir:dir,goaliePreview:{source:'HockeyEngine.updateGoalie · 90 Hz',puckMode:time>=5.4&&time<6.4||time>=8?'engine-free-puck':'scripted-route',event:state.event?.type||null,goal:state.score[opponent]>0}};
  };
  const frames=[snapshot(0)],step=1/TRACE_FPS;
  for(let frame=1;frame<=POST_DURATION*TRACE_FPS;frame++){
    const before=(frame-1)/TRACE_FPS,time=frame/TRACE_FPS;
    if(frame===Math.round(6.4*TRACE_FPS)+1)boardEnd={...state.puck};
    if(frame===8*TRACE_FPS+1){Object.assign(state.puck,{vx:-dir*9,vz:.8,vy:0,owner:null});engine.shotTeam=opponent;engine.lastShooter=null;engine.shotAge=0;}
    engine.elapsed+=step;engine.shotAge+=step;goalie.actionTimer=Math.max(0,goalie.actionTimer-step);
    if(!goalie.actionTimer&&!goalie.saveCaught)goalie.action='idle';
    engine.updateGoalie(goalie,step);goalie.x+=goalie.vx*step;goalie.z+=goalie.vz*step;
    engine.rinkCollision(goalie,.38,.12);engine.netCollision(goalie,.42);
    if(before>=5.4&&before<6.4||before>=8)engine.updatePuck(step);
    else Object.assign(state.puck,scripted(time));
    frames.push(snapshot(time));
  }
  return frames;
}
function interpolateRecord(a,b,t){
  const result={...a};for(const key of Object.keys(a)){
    if(['goaliePostSide','goaliePostLocalSide','goalieDefenseDir','saveSide'].includes(key))continue;
    if(typeof a[key]==='number'&&typeof b[key]==='number')result[key]=key==='heading'?a[key]+Math.atan2(Math.sin(b[key]-a[key]),Math.cos(b[key]-a[key]))*t:lerp(a[key],b[key],t);
    else if(a[key]&&b[key]&&typeof a[key]==='object'&&typeof b[key]==='object')result[key]=interpolateRecord(a[key],b[key],t);
  }return result;
}

/** Fixed 90 Hz goalkeeper AI, with a scripted route and two real free-puck phases. */
export function sampleGoaliePostSequence(time,base={}){
  const key=[base.team||'RUS',base.id||'',getGrip({...base,goalie:true}).catcherHand].join('|');
  let trace=postTraces.get(key);if(!trace){trace=buildPostTrace(base);postTraces.set(key,trace);}
  const position=clamp(Number(time)||0,0,POST_DURATION)*TRACE_FPS,index=Math.floor(position),next=Math.min(trace.length-1,index+1),sample=interpolateRecord(trace[index],trace[next],position-index);
  return {...base,...sample,goalie:true,shotPhase:null};
}

const boardTraces=new Map(),BOARD_DURATION=6;
function buildBoardTrace(base){
  const team=base.team==='CAN'?'CAN':'RUS',opponent=team==='RUS'?'CAN':'RUS',rosters={};
  for(const country of['RUS','CAN']){
    const players=Array.from({length:5},(_,i)=>({id:`board-preview-${country}-${i}`,position:i<3?'C':'D',number:i+1}));
    players.push(country===team?{...base,id:base.id||'board-preview-goalie',position:'G',shootsCatches:getGrip({...base,goalie:true}).catcherHand}:{id:'board-preview-other-goalie',position:'G',number:1});rosters[country]={players};
  }
  const engine=new HockeyEngine({rosters,playerTeam:team,seed:7}),state=engine.state,goalie=state.players.find(p=>p.team===team&&p.goalie),dir=state.attack[team],goalX=-dir*RINK.goalLineX,step=1/TRACE_FPS;
  // Isolate the goalkeeper test. No invisible skater can block the bank shot.
  state.players=[goalie];state.phase='playing';state.phaseTimer=0;state.controlledId=goalie.id;
  Object.assign(goalie,{x:goalX+dir*1.1,z:0,heading:dir===1?0:Math.PI,vx:0,vz:0});
  const depth=16,vx=18,z=8,bound=RINK.halfWidth-RINK.puckRadius,vz=(bound-z+bound/.77)/(depth/vx);
  Object.assign(state.puck,{x:goalX+dir*depth,z,y:RINK.puckHalfHeight,vx:0,vz:0,vy:0,owner:null});
  for(let frame=0;frame<60;frame++){engine.updateGoalie(goalie,step);goalie.x+=goalie.vx*step;goalie.z+=goalie.vz*step;}
  let boardRebound=false,contact=false,impactDrop=null,previousVZ=0;
  const snapshot=time=>({...recordGoalie(goalie),puck:{...state.puck,held:false},goalieDefenseDir:dir,sequencePhase:time<.8?'Настоящий AI · шайба перед бортом':!boardRebound?'Бросок 30 м/с к боковому борту':!contact?'Отскок от борта · перехват и посадка':goalie.goalieStickTimer>0?'Настоящий контакт крюка · отвод к борту':'Настоящий сейв · отбитие или накрытие',goaliePreview:{source:'HockeyEngine.updateGoalie · 90 Hz',puckMode:time<.8?'stationary-puck':'engine-free-puck',boardRebound,contact,impactDrop,goal:state.score[opponent]>0,event:state.event?.type||null,shotSpeed:Math.hypot(vx,vz)}});
  const frames=[snapshot(0)];
  for(let frame=1;frame<=BOARD_DURATION*TRACE_FPS;frame++){
    const time=frame/TRACE_FPS;
    if(frame===.8*TRACE_FPS+1){Object.assign(state.puck,{vx:-dir*vx,vz,vy:0,owner:null});engine.shotAge=0;engine.shotTeam=opponent;}
    engine.elapsed+=step;engine.shotAge+=step;goalie.actionTimer=Math.max(0,goalie.actionTimer-step);
    if(!goalie.actionTimer&&!goalie.saveCaught)goalie.action='idle';
    if(state.phase==='playing'){
      engine.updateGoalie(goalie,step);goalie.x+=goalie.vx*step;goalie.z+=goalie.vz*step;engine.netCollision(goalie,.42);engine.rinkCollision(goalie,.38,.12);
      if(time>.8){previousVZ=state.puck.vz;engine.updatePuck(step);if(previousVZ>0&&state.puck.vz<0&&!contact)boardRebound=true;if(!contact&&state.event?.type==='save'){contact=true;impactDrop=goalie.goalieSaveDrop;}}
    }
    frames.push(snapshot(time));
  }
  return frames;
}

/** Real side-board puck physics and the same AI/pose state used in the match. */
export function sampleGoalieBoardSequence(time,base={}){
  const key=[base.team||'RUS',base.id||'',getGrip({...base,goalie:true}).catcherHand].join('|');
  let trace=boardTraces.get(key);if(!trace){trace=buildBoardTrace(base);boardTraces.set(key,trace);}
  const position=clamp(Number(time)||0,0,BOARD_DURATION)*TRACE_FPS,index=Math.floor(position),next=Math.min(trace.length-1,index+1);
  return{...base,...interpolateRecord(trace[index],trace[next],position-index),goalie:true,shotPhase:null};
}

const approachTraces=new Map(),APPROACH_DURATION=6;
function buildApproachTrace(base){
  const team=base.team==='CAN'?'CAN':'RUS',opponent=team==='RUS'?'CAN':'RUS',rosters={};
  for(const country of ['RUS','CAN']){
    const players=Array.from({length:5},(_,i)=>({id:`approach-${country}-${i}`,position:i<3?'C':'D',number:i+1}));
    players.push(country===team?{...base,id:base.id||'approach-goalie',position:'G',shootsCatches:getGrip({...base,goalie:true}).catcherHand}:{id:'approach-other-goalie',position:'G',number:1});rosters[country]={players};
  }
  const engine=new HockeyEngine({rosters,playerTeam:team,seed:2026}),state=engine.state,goalie=state.players.find(p=>p.team===team&&p.goalie),attacker=state.players.find(p=>p.team===opponent&&!p.goalie),dir=state.attack[team],goalX=-dir*RINK.goalLineX;
  state.players=[goalie,attacker];state.phase='playing';state.phaseTimer=0;state.controlledId=goalie.id;
  Object.assign(goalie,{x:goalX+dir*.85,z:0,heading:dir===1?0:Math.PI,vx:0,vz:0});
  Object.assign(attacker,{x:goalX+dir*16,z:2.4,heading:dir===1?Math.PI:0,vx:0,vz:0});
  Object.assign(state.puck,{owner:attacker.id,x:attacker.x,z:attacker.z,y:RINK.puckHalfHeight,vx:0,vz:0,vy:0});
  let released=false,saved=false;
  const snapshot=time=>({...recordGoalie(goalie),puck:{...state.puck,held:state.puck.owner===goalie.id},goalieDefenseDir:dir,sequencePhase:time<3.4?'Нападающий сближается · вратарь приседает и закрывает угол':time<4?'Подготовка к броску · руки перед корпусом':!released?'Бросок · ожидание контакта крюка':!saved?'Реакция на реальную траекторию шайбы':'Сейв · удержание или отбитие',goaliePreview:{source:'HockeyEngine.updateGoalie · 90 Hz',puckMode:released?'engine-free-puck':'carrier-owned',released,saved,goal:state.score[opponent]>0}});
  const frames=[snapshot(0)],step=1/TRACE_FPS;
  for(let n=1;n<=APPROACH_DURATION*TRACE_FPS;n++){
    const time=n/TRACE_FPS;
    if(time<3.4){const u=clamp(time/3.4),s=smooth(u),v=6*u*(1-u)/3.4;Object.assign(attacker,{x:goalX+dir*(16-10*s),z:2.4-1.7*s,vx:-dir*10*v,vz:-1.7*v});}
    else if(time<4){attacker.vx=attacker.vz=0;}
    if(n===4*TRACE_FPS)engine.executeShot(attacker,.7,.75,true,'shoot');
    engine.elapsed+=step;engine.shotAge+=step;
    for(const p of state.players){p.actionTimer=Math.max(0,p.actionTimer-step);if(!p.actionTimer&&!p.saveCaught)p.action='idle';}
    engine.updateGoalie(goalie,step);goalie.x+=goalie.vx*step;goalie.z+=goalie.vz*step;engine.netCollision(goalie,.42);engine.rinkCollision(goalie,.38,.12);
    engine.updatePendingActions(step);released||=state.shots[opponent]>0;
    if(state.phase==='playing')engine.updatePuck(engine.puckReleaseRemainder??step);
    saved||=state.event?.type==='save';frames.push(snapshot(time));
  }
  return frames;
}

/** Carrier approach and an actual scheduled shot through the match controller. */
export function sampleGoalieApproachSequence(time,base={}){
  const key=[base.team||'RUS',base.id||'',getGrip({...base,goalie:true}).catcherHand].join('|');
  let trace=approachTraces.get(key);if(!trace){trace=buildApproachTrace(base);approachTraces.set(key,trace);}
  const position=clamp(Number(time)||0,0,APPROACH_DURATION)*TRACE_FPS,index=Math.floor(position),next=Math.min(trace.length-1,index+1);
  return{...base,...interpolateRecord(trace[index],trace[next],position-index),goalie:true,shotPhase:null};
}
