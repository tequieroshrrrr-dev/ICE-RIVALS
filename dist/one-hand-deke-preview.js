import {HockeyEngine} from './engine.js';
import {TEAMS} from './data.js';
import {getGrip} from './handedness.js';
import {stickContactWorld} from './stick-contact.js';
import {sampleOneHandDeke} from './one-hand-deke.js';

export const ONE_HAND_PREVIEW_DURATION=4;
const FPS=90,cache=new Map();
const clone=value=>structuredClone(value);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function build(base){
  const team=base.team==='RUS'?'RUS':'CAN',shoots=getGrip(base).shoots;
  const engine=new HockeyEngine({rosters:TEAMS,playerTeam:team,seed:7});
  const player=engine.state.players.find(p=>p.team===team&&!p.goalie),state=engine.state;
  Object.assign(player,{x:0,z:0,vx:1.5,vz:0,heading:0,shootsCatches:shoots,stick:{...player.stick,shootsCatches:shoots},stickShift:0});
  state.players=[player];state.controlledId=player.id;state.phase='playing';state.phaseTimer=0;state.faceoff.active=false;
  Object.assign(state.puck,stickContactWorld(player),{owner:player.id,vx:player.vx,vz:0,vy:0});
  const record=time=>({time,player:clone(player),puck:clone(state.puck)}),trace=[record(0)];
  for(let frame=1;frame<=ONE_HAND_PREVIEW_DURATION*FPS;frame++){
    engine.update(1/FPS,{dekePressed:frame===46});
    trace.push(record(frame/FPS));
  }
  return trace;
}
const interpolate=(a,b,t)=>{
  const result=clone(a);
  for(const key of ['x','z','y','vx','vz','vy','actionTimer'])if(Number.isFinite(a[key])&&Number.isFinite(b[key]))result[key]=a[key]+(b[key]-a[key])*t;
  if(Number.isFinite(a.heading)&&Number.isFinite(b.heading))result.heading=a.heading+Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading))*t;
  return result;
};

/** Replay of native possession/skating and the actual keyboard/gamepad action. */
export function sampleOneHandDekeSequence(time,base={}){
  const key=[base.team,getGrip(base).shoots].join('|');let trace=cache.get(key);
  if(!trace){trace=build(base);cache.set(key,trace);}
  const position=clamp(Number(time)||0,0,ONE_HAND_PREVIEW_DURATION)*FPS,index=Math.floor(position),a=trace[index],b=trace[Math.min(trace.length-1,index+1)],fraction=position-index;
  const p=interpolate(a.player,b.player,fraction),puck=interpolate(a.puck,b.puck,fraction),active=p.action==='deke';
  const gesture=active?sampleOneHandDeke(p.actionDuration-p.actionTimer,{duration:p.actionDuration}):null;
  return {...base,...p,id:base.id||p.id,stick:base.stick,goalie:false,shotPhase:null,
    puck:{...puck,owner:puck.owner===p.id?(base.id||p.id):puck.owner,held:false},
    sequencePhase:gesture?.phase||(position/FPS<.5?'Скольжение · две руки на клюшке':'Нижняя рука вернулась · обычное ведение'),
    dekePreview:{source:'HockeyEngine.update · 90 Hz',scenario:'native-owned-puck-one-handed-deke',active,releaseWeight:gesture?.releaseWeight||0}};
}
