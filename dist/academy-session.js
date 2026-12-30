import {ACADEMY_DRILLS,ACADEMY_CATEGORIES} from './academy-drills.js';
import {createAcademyPractice} from './academy-practice.js';
import {RUSH_DRILLS,createRush} from './academy-rush.js';

// Keep the 40 foundation lessons intact. Finishing combinations also appear
// in the relevant skill filter, without duplicating a lesson in the totals.
export const lessons=[...ACADEMY_DRILLS,...RUSH_DRILLS];
export const categories=[{id:'rush',title:'Выходы на ворота'},...ACADEMY_CATEGORIES,
 {id:'dekes',title:'Финты'}];
export function selectLessons(category){
 return lessons.filter(d=>!category||d.category===category||
  (category==='dekes'&&d.steps.some(g=>g.requireDeke))||
  (category==='shooting'&&d.steps.some(g=>g.kind==='score'))||
  (category==='passing'&&d.steps.some(g=>g.kind==='pass-return'||g.kind==='board-return')));
}

const step=1/90;
export const skillSeconds=30;
const started=input=>Math.hypot(input.moveX||0,input.moveZ||0)>.04||
 input.passPressed||input.dekePressed||input.shootHeld||input.shootReleased;
export function createTrainingSession({drillId,playerTeam,playerId,rosters,demo=false,seed=51017}){
 const lesson=lessons.find(d=>d.id===drillId);
 if(!lesson)throw Error('Unknown training lesson: '+drillId);
 const rush=lesson.category==='rush';
 const options={lesson,drillId,playerTeam,playerId,rosters,demo,seed};
 const practice=rush?createRush(options):createAcademyPractice(options);
 if(!rush)practice.setDemo(demo);
 const {state,engine,actor,metrics}=practice;
 let waiting=rush&&!demo,buffer=0;
 state.academy.waiting=waiting;
 const pending={};
 function tick(dt,input={}){
  if(!(dt>0)||state.paused||state.academy.completed)return;
  if(waiting&&!started(input))return;
  waiting=false;
  for(const key in input)if(input[key]&&/Pressed$|Released$|^cancelShot$/.test(key))pending[key]=true;
  buffer+=Math.min(.25,dt);
  while(buffer+1e-10>=step&&!state.academy.completed){
   buffer-=step;
   const sample={...input};
   for(const key in sample)if(/Pressed$|Released$|^cancelShot$/.test(key))sample[key]=false;
   for(const key in pending){sample[key]=pending[key];delete pending[key]}
   practice.tick(step,sample);
   const a=state.academy;
   a.waiting=false;
   if(rush)continue;
   if(a.completed)Object.assign(a,{success:true,reason:'Зачёт'});
   else if(state.phase==='goal')Object.assign(a,{completed:true,success:false,reason:'Гол не тем броском'});
   else if(metrics.elapsed+1e-8>=skillSeconds)Object.assign(a,{completed:true,success:false,reason:'Время вышло'});
  }
 }
 return {engine,state,actor,metrics,lesson,demo,tick,
  get completed(){return state.academy.completed},get currentGate(){return state.academy.currentGate}};
}

// A replay never owns a score. Credit only the live attempt, once, and
// keep separate totals per skater and drill for this visit to the academy.
export function createSeries(){
 const totals=new Map(),counted=new WeakSet();
 return session=>{
  const key=session.actor.id+'/'+session.lesson.id;
  const record=totals.get(key)||{wins:0,attempts:0};
  if(!session.demo&&session.completed&&!counted.has(session)){
   counted.add(session);
   record.attempts++;
   if(session.state.academy.success)record.wins++;
   totals.set(key,record);
  }
  return {...record};
 };
}
