import {HockeyEngine} from './engine.js';
import {RINK} from './rink.js';
import {aimShot,goalieForPreview} from './goalie-shot-analysis.js';

// One isolated, reproducible trial through the existing match engine. Skater
// AI and rules are disabled; present skaters retain their velocity and contact
// geometry. The goalkeeper uses its normal update and save logic.
export function simulateGoalieShot(source,goalieId,{origin,target,speed,stance='live',seed=1}={}){
 const sourceGoalie=source.state.players.find(p=>p.id===goalieId&&p.goalie);
 if(!sourceGoalie)throw Error('Вратарь отсутствует на льду');
 const attacking=sourceGoalie.team==='RUS'?'CAN':'RUS',e=new HockeyEngine({rosters:source.rosters,playerTeam:source.state.playerTeam,difficulty:source.options.difficulty||'normal',seed,periodSeconds:120}),s=e.state;
 s.attack={...source.state.attack};s.phase='playing';s.timeLeft=60;s.faceoff.active=false;s.controlledId=null;s.players=[];s.bench=[];
 const clone=value=>JSON.parse(JSON.stringify(value));
 for(const p of source.state.players){const copy=e.player(p.id);if(copy){Object.assign(copy,clone(p));s.players.push(copy);}}
 const goalie=e.player(goalieId);Object.assign(goalie,goalieForPreview(goalie,stance));
 e.elapsed=source.elapsed;e.updateSkaterAI=()=>{};e.updateLineChanges=()=>{};e.updateRules=()=>{};
 const dir=s.attack[goalie.team],goalX=-dir*RINK.goalLineX;
 // The same horizontal error scale as an ordinary human shot. This is a
 // simulation of the current game tuning, not measured real-world accuracy.
 const error=.10*Math.max(1,Math.hypot(goalX-origin.x,origin.z)/12),adjusted={...target,z:target.z+(e.random()-.5)*error};
 Object.assign(s.puck,aimShot(origin,goalX,adjusted,speed),{goalNet:null});
 const shooter=source.player(source.state.puck.owner)||source.state.players.find(p=>p.team===attacking&&!p.goalie);
 e.shotTeam=attacking;e.lastShooter=shooter?.id||null;e.shotAge=0;
 e.shotContext={id:1,team:attacking,distance:Math.hypot(goalX-origin.x,origin.z),releasedAt:e.elapsed,lateralSpeed:shooter?.vz||0,seed};
 let save=false,block=false,frame=false;const emit=e.emit.bind(e);
 e.emit=(type,...args)=>{if(type==='save')save=true;if(type==='shot-block')block=true;if(type==='post')frame=true;return emit(type,...args);};
 const sign=s.attack[attacking];let outcome='unresolved';
 for(let i=0;i<180&&s.phase==='playing';i++){
  e.update(1/90,{});
  if(s.score[attacking]){outcome='goal';break;}
  if(save){outcome='save';break;}
  if(block){outcome='block';break;}
  if(s.puck.x*sign>RINK.goalLineX+1){outcome='miss';break;}
 }
 return {outcome,frame,seed};
}
