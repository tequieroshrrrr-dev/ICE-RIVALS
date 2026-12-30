import {HockeyEngine} from './engine.js';
import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {restart33} from './stride33.js';
import {rushLayout} from './rush-layout.js';

const rush=(attackers,defenders,cue)=>({
 id:'rush-'+attackers+'-'+defenders,category:'rush',title:'Выход '+attackers+' × '+defenders,
 attackers,defenders,puck:true,steps:[{kind:'rush',cue}],instructions:[cue],limit:15
});
export const RUSH_DRILLS=[
 rush(2,1,'Если защитник встречает тебя, отдай пас на дальнюю штангу. Если закрыл пас, бросай сам.'),
 rush(2,2,'Пересеки синюю с шайбой. Уведи защитника на фланг и найди партнёра поперечным пасом.'),
 rush(2,3,'Сохрани шайбу под давлением, подожди открытия партнёра и бросай из свободной зоны.'),
 rush(3,3,'Растяни оборону по ширине, ищи третьего игрока вторым темпом. Иди на добивание.')
];

// Keep the full match AI, contacts, goalie and rules. There is only one
// attacking shift. End at the whistle before a faceoff replaces the unit.
class RushEngine extends HockeyEngine{
 updateLineChanges(){}
 whistle(type,text,point,team){
  if(this.state.delayedPenalty)return super.whistle(type,text,point,team);
  this.state.phase='whistle';
  this.emit(type,text,team);
 }
 emit(type,text,team,detail){
  super.emit(type,text,team,detail);
  const m=this.attempt;
  if(!m)return;
  if(team===this.state.playerTeam){
   if(type==='shot')m.shots++;
   if(type==='pass')m.passes++;
   if(type==='goal')m.goals++;
  }else if(type==='save')m.saves++;
 }
}

function place(engine,lesson,playerId){
 const s=engine.state,team=s.playerTeam,other=team==='RUS'?'CAN':'RUS';
 const {attack,defense}=rushLayout(lesson.attackers,lesson.defenders);
 const available=new Set(engine.allPlayers);
 const pick=(side,position,id)=>{
  const options=[...available].filter(p=>p.team===side&&!p.goalie&&(!id||p.id===id));
  const p=options.find(q=>q.position===position)||options.find(q=>(q.position==='D')===(position==='D'))||options[0];
  if(!p)throw Error('Нет игрока для выхода '+side+' '+(id||position));
  available.delete(p);
  return p;
 };
 function line(rows,side,roles,indices){
  return rows.map(([x,z,vx,vz],i)=>{
   const p=pick(side,roles[i],side===team&&i===0?playerId:null);
   return Object.assign(p,{x,z,vx,vz,position:roles[i],index:indices[i]});
  });
 }
 const attackers=line(attack,team,['LW','RW','C'],[0,2,1]);
 const defenders=line(defense,other,['D','D','C'],[3,4,1]);
 const goalie=s.players.find(p=>p.team===other&&p.goalie);
 if(!goalie)throw Error('Нет вратаря для выхода '+other);
 Object.assign(goalie,{x:RINK.goalLineX-1.1,z:0,vx:0,vz:0,drawSet:0});
 const players=[...attackers,...defenders,goalie],actor=attackers[0];
 Object.assign(s,{players,bench:[],phase:'playing',phaseTimer:0,faceoff:{active:false},
  attack:{[team]:1,[other]:-1},controlledId:actor.id,event:null});
 engine.allPlayers=players.slice();
 for(const p of players){
  const heading=p.team===team?0:Math.PI;
  Object.assign(p,{heading,gazeYaw:heading,actionAimHeading:heading,
   action:p.goalie?'idle':'skate',actionTimer:0,faceoffReady:false});
  for(const key of ['drawRole','drawWon','drawLoad','drawImpact56','drawLoss56','drawGrip56'])delete p[key];
  engine.skatingStates.reset(p);
  if(p.motion33&&!p.goalie)restart33(p);
 }
 Object.assign(s.puck,stickContactWorld(actor),{owner:actor.id,vx:actor.vx,vz:actor.vz,vy:0});
 engine.lastTouch=actor.id;
 return actor;
}

export function createRush({lesson,playerTeam,playerId,rosters,seed,demo}){
 const engine=new RushEngine({rosters,playerTeam,seed,cpuMatch:demo,periodSeconds:120,difficulty:'normal'});
 const actor=place(engine,lesson,playerId),state=engine.state;
 if(demo)state.controlledId=null;
 const metrics=engine.attempt={elapsed:0,shots:0,passes:0,saves:0,goals:0};
 const currentGate=lesson.steps[0];
 const a=state.academy={lesson,lessonId:lesson.id,actorId:actor.id,demo,physicsHz:90,
  currentGate,metrics,gateIndex:0,totalGates:1,progress:0,completed:false};
 function tick(step,input){
  if(input.cancelShot&&!demo){
   engine.cancelAction(state.controlledId);engine.requireShotRelease=true;
   input={...input,shootReleased:false};
  }
  engine.update(step,input);
  metrics.elapsed=engine.elapsed;
  const owner=engine.player(state.puck.owner);
  const success=state.score[playerTeam]>0;
  let reason='';
  if(success)reason='Гол';
  else if(state.phase!=='playing')reason=state.event?.text||'Свисток';
  else if(owner&&owner.team!==playerTeam)reason=owner.goalie?'Шайба у вратаря':'Соперник забрал шайбу';
  else if(state.puck.x<0)reason='Шайба вышла за центр площадки';
  else if(metrics.elapsed+1e-8>=lesson.limit)reason='Время вышло';
  if(reason)Object.assign(a,{completed:true,success,reason,gateIndex:+success,progress:+success});
 }
 return {engine,state,actor,tick,lesson,metrics,currentGate,get completed(){return a.completed}};
}
