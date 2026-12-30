// This clock advances only on presented match frames. It never writes to the
// simulation, advances a replay or consumes gameplay RNG.
import {crowdEvent} from './rink-cues.js';
import {WHISTLE_PAUSE} from './goalie-hold.js';

// One safe reverse angle at the whistle. No changes to the attacking
// direction or the active player's controls during a live possession.
export function freezeCamera59(s,mode,aspect){
 if(!s?.cpuMatch||mode!=='broadcast'||s.phase!=='goalieStop'||s.shootout||s.academy)return null;
 const keeper=s.players.find(p=>p.goalie&&p.saveType==='hold'&&p.action==='save');
 if(!keeper)return null;
 const dir=s.attack[keeper.team],d=Math.max(1,1.25/aspect);
 const time=Math.max(0,Math.min(1,1-s.phaseTimer/WHISTLE_PAUSE));
 const reach=d*(5.5-.55*time);
 // Stay on the broadcast side of the rink. Prefer the unobstructed line.
 for(const side of [.68,1.15,.27]){
  const x=dir*reach,z=reach*side;
  if(s.players.some(p=>{
   if(p===keeper)return false;
   const a=p.x-keeper.x,b=p.z-keeper.z,t=(x*a+z*b)/(x*x+z*z);
   return t>0&&t<.72&&Math.hypot(a-x*t,b-z*t)<.61;
  }))continue;
  return {position:[keeper.x+x,2.13+.18*time,keeper.z+z],target:[keeper.x,.91,keeper.z],fov:32,mode:'cover'};
 }
 return null;
}

const hold={save:1.65,post:1.65,'shot-block':1.4,penalty:2.65,offside:1.55,icing:1.55,freeze:1.5};
const rank={freeze:1,'shot-block':2,save:3,post:4,icing:5,offside:5,penalty:6};
export const teamName=(id,en)=>id==='CAN'?(en?'CANADA':'КАНАДА'):id==='RUS'?(en?'RUSSIA':'РОССИЯ'):'';
export function airClock59(seconds){
 const t=Math.max(0,Math.ceil(seconds||0));
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function strength(s){
 const units={RUS:0,CAN:0};
 for(const p of s.players)if(!p.goalie)units[p.team]++;
 return units;
}

export function director59(){
 let match,elapsed,age,eventId,story,replayAngle,cutAge,mode;
 return function frame(s,dt,view={},blocked=false){
  if(!s||s.shootout||s.academy){match=null;return null;}
  if(match!==s){
   match=s;elapsed=age=0;story=null;eventId=null;replayAngle=-1;cutAge=10;mode='';
  }
  if(blocked||(s.paused&&s.phase!=='finished'))return null;
  dt=Math.max(0,Math.min(.15,dt||0));elapsed+=dt;age+=dt;cutAge+=dt;
  const ev=crowdEvent(s)||{};
  const fresh=ev.id!==eventId;eventId=ev.id;
  const next=s.warmup?'opening':view.active?'replay':s.phase;
  const changed=next!==mode;
  if(changed){
   mode=next;age=0;
   if(next!=='playing'||!story||story.type!=='save')story=null;
   if(next==='replay'||next==='goal')cutAge=0;
  }
  const base={mode,age,elapsed,units:strength(s),cutAge,story:null};
  if(mode==='opening')return {...base,shot:s.warmup.shot59,time:s.warmup.time};
  if(mode==='replay'){
   if(view.angleIndex!==replayAngle){cutAge=0;replayAngle=view.angleIndex;}
   return {...base,cutAge,angle:replayAngle,total:view.angleCount,progress:view.progress,rate:view.playbackRate};
  }
  if(mode==='goal'){
   const team=s.goalCelebration?.team||s.event?.team;
   return {...base,team,scorer:s.scorer||''};
  }
  if(story&&elapsed>=story.end)story=null;
  if(fresh&&hold[ev.type]&&(!story||rank[ev.type]>rank[story.type]||elapsed-story.start>1.1)){
   story={team:ev.team,type:ev.type,detail:ev.detail,start:elapsed,end:elapsed+hold[ev.type]};
  }
  if(mode==='playing'&&story&&['penalty','icing','offside'].includes(story.type))story=null;
  return {...base,story};
 };
}
