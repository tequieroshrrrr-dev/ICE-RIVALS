// All times in seconds on the presentation clock. The rink's X axis runs
// between the goals; supporters keep their allegiance when the ends change.
const cues={
 goal:     [[12,13,14,15,16,17],[18,19,20,21]],
 final:    [[29,12,17],[19,20,18]],
 shot:     [[6,7,8],[9,10,11]],
 save:     [[22,23,4],[18,21,19]],
 post:     [[20,10,11],[9,24,7]],
 hit:      [[5,13,4],[24,10,8]],
 penalty:  [[25,26,27],[4,23,5]],
 faceoff:  [[3,1,7],[3,2,7]],
 freeze:   [[0,2],[0,2]],
 'shot-block':[[1,4,23],[7,20,2]],
 'delayed-penalty':[[26,27,3],[8,3,1]],
 offside:  [[21,2,3],[0,1,2]],
 icing:    [[1,2,3],[0,2,3]]
};
const aliases=new Set(['faceoff','freeze','icing','offside']);
const mix=(v,a,b)=>a+(b-a)*v;
const clamp=x=>Math.min(1,Math.max(0,x));
function hash(i){
 const n=Math.imul(i+71,2654435761);
 return (Math.imul(n^(n>>>16),2246822519)>>>0)/4294967296;
}
const teamOf=t=>t==='RUS'||t==='CAN'?t:null;

// One generation represents one incident. Repeated HUD packets, rebound
// chains and routine passes must not keep restarting an entire section.
export function createCrowdReactions(){
 let pending=null,serial=0,lastTime=-1,lastGoal=-1,previousId=null;
 function reset(){pending=null;lastTime=-1;lastGoal=-1;previousId=null;serial=0;}
 function react(type,team,time,duration=2.1,state){
  if(!Object.hasOwn(cues,type)||!Number.isFinite(time))return;
  if(time<lastTime)reset();
  const id=state?.event?.id;
  if(id!=null&&id===previousId)return;
  const old=pending,age=time-(old?.start??-Infinity);
  if(old&&age<old.duration){
   if(old.type==='final'||(old.type==='goal'&&type!=='final'))return;
   if(old.type===type&&old.team===team&&age<.75)return;
   if(aliases.has(type)&&age<1.05&&!aliases.has(old.type))return;
  }
  const side=teamOf(team)||teamOf(type==='final'?state?.winner:state?.event?.team);
  if(!side&&!aliases.has(type)&&type!=='final')return;
  const goal=type==='goal',end=state?.attack?.[side]||0;
  const explicit=state?.event?.goalX??state?.event?.goalSide??state?.lastGoal?.goalX;
  const location=goal?(Math.sign(explicit||end||state?.puck?.x)||0)*26:state?.puck?.x;
  const x=Number.isFinite(location)?location:0,z=goal?0:state?.puck?.z||0;
  previousId=id;
  pending={type,team:side,start:time,x,z,serial:++serial,
   duration:goal&&state?5.8:duration};
  if(goal)lastGoal=time;
 }
 function eventAt(time,remaining,team,state){
  if(time<lastTime)reset();
  lastTime=time;
  if(remaining>0&&teamOf(team)&&pending?.type!=='final'){
   const start=time-5.8+remaining;
   if(start>lastGoal+.15&&pending?.type!=='goal'){
    // A replay cut or a score change can omit the original goal event.
    react('goal',team,time,5.8,state);
    if(pending?.type==='goal'){pending.start=start;lastGoal=start;}
   }
  }
  if(pending&&time-pending.start>=pending.duration)pending=null;
  return pending;
 }
 return {reset,react,eventAt};
}

// Called only when a batch receives a new incident, never once per spectator.
export function sectionReaction(event,section){
 const {type,team,start,x,z,serial,duration}=event;
 const {id,near}=section;
 const own=team===section.team;
 const local=clamp(1-Math.hypot(section.x-x,section.z-z)/78);
 const jitter=hash(id*17+serial*13+(near?0:59));
 const major=type==='goal'||type==='final';
 const delay=(type==='final'?.10:.06+.41*(1-local))+(near?0:.072)+.114*jitter;
 const energy=hash(id*7+serial*5+(near?41:2));
 // Distant sections largely keep watching for a hit or an ordinary shot.
 const interested=major||aliases.has(type)||energy<.29+.67*local;
 const pool=cues[type][own?0:1];
 const index=(id*7+serial+(near?0:3))%pool.length;
 const clip=interested?pool[index]:0;
 const tail=major&&duration>3?mix(energy,own?.68:.39,own?1:.64):mix(energy,.79,1);
 return {serial,clip,at:start+delay,until:start+duration*tail,own,local};
}
