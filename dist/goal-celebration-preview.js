import {HockeyEngine} from './engine.js';
import {TEAMS} from './data.js';
import {GOAL_CELEBRATION} from './goal-celebration-layout.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const copy=value=>typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
const angleMix=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

/** A recorded native match stoppage for the existing motion viewer. The
 * engine owns scoring, lineup, routing, bench contacts and the next faceoff. */
export function runGoalCelebrationPreview({team='CAN',rosters=TEAMS,displayFps=30,seed=7919}={}){
  const engine=new HockeyEngine({rosters,playerTeam:team,cpuMatch:true,seed,periodSeconds:120}),s=engine.state;
  const scorer=s.players.find(p=>p.team===team&&!p.goalie&&p.position==='C')||s.players.find(p=>p.team===team&&!p.goalie);
  s.phase='playing';s.phaseTimer=0;engine.lastTouch=scorer.id;engine.scoreGoal(team);
  const initial=s.goalCelebration,frames=[],stages=[{time:0,label:'Руки вверх'}],seen=new Set(['raise']),hz=clamp(Number(displayFps)||30,10,90),interval=1/hz;
  let time=0,next=0,finished=false,benchAt=null;
  for(let tick=0;tick<=90*22;tick++){
    const parts=s.goalCelebration?.participants||[],stage=s.phase==='faceoff'?'faceoff':time<GOAL_CELEBRATION.raiseSeconds?'raise':parts.some(p=>p.stage==='rail')?'bench':parts.some(p=>p.stage==='approach'||p.stage==='queue')?'approach':'raise';
    if(!seen.has(stage)){seen.add(stage);stages.push({time,label:stage==='bench'?'Вдоль своей скамейки':stage==='faceoff'?'Следующее вбрасывание':'Подъезд всем звеном'});if(stage==='bench')benchAt=time;}
    if(time+1e-8>=next||s.phase!=='goal'){frames.push({time,state:copy(s),stage});next+=interval;}
    if(s.phase!=='goal'){finished=true;break;}
    engine.update(1/90,{});time+=1/90;
  }
  const completed=initial.participants.every(p=>p.done);
  return {duration:time,frames,stages,team,scorerId:scorer.id,metrics:{source:'native-HockeyEngine.scoreGoal/update',completed,faceoff:finished&&s.phase==='faceoff',participants:initial.participants.map(p=>p.playerId),seats:initial.seats.map(p=>p.playerId),contacts:copy(initial.contacts),benchAt,clockBefore:120,clockAfter:s.timeLeft}};
}

/** Fresh, inspectable match state. Interpolation changes only recorded roots;
 * hand targets and phase transitions remain the engine's native observations. */
export function sampleGoalCelebrationPreview(trace,time=0){
  if(!trace?.frames?.length)return null;
  const t=clamp(Number(time)||0,0,trace.duration),frames=trace.frames;
  let lo=0,hi=frames.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(frames[mid].time<=t)lo=mid;else hi=mid-1;}
  const a=frames[lo],b=frames[Math.min(lo+1,frames.length-1)],state=copy(a.state),u=b.time>a.time?clamp((t-a.time)/(b.time-a.time),0,1):0;
  if(state.phase===b.state.phase){const next=new Map(b.state.players.map(p=>[p.id,p]));for(const p of state.players){const q=next.get(p.id);if(!q||Math.hypot(p.x-q.x,p.z-q.z)>2)continue;for(const key of ['x','z','vx','vz'])p[key]+=((q[key]||0)-(p[key]||0))*u;p.heading=angleMix(p.heading,q.heading,u);if(p.celebration&&q.celebration)for(const key of ['raiseWeight','fistWeight','elapsed'])p.celebration[key]+=(q.celebration[key]-p.celebration[key])*u;}}
  return {time:t,state,stage:a.stage};
}
