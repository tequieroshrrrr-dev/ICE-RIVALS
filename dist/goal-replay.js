// Actual match snapshots, never a stock animation. The caller pauses live physics
// only while active, continues capture during pending, and clears on a new match.
import {RINK} from './rink.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const mix=(a,b,t)=>a+(b-a)*t;
const angleMix=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const ANGLES={attack:'ЗА АТАКУЮЩИМ',goal:'СБОКУ ВОРОТ',overhead:'СВЕРХУ',cinematic:'КИНО · ЗАМЕДЛЕННО'};

// Copy the full plain simulation payload, including nested event/line metadata.
// Renderer changes to a returned frame can never corrupt the recording.
function copy(value){
  if(value===null||typeof value!=='object')return value;
  if(Array.isArray(value))return value.map(copy);
  const result={};
  for(const [key,item]of Object.entries(value)){
    if(typeof item!=='function'&&item!==undefined)result[key]=copy(item);
  }
  return result;
}

function interpolateEntity(result,next,t){
  if(!next)return;
  // A lineup/faceoff teleport is a cut, never a flight across the rink.
  if(Math.hypot(finite(next.x)-finite(result.x),finite(next.z)-finite(result.z))>5)return;
  for(const key of ['x','y','z','vx','vy','vz','stamina','stun','possessionTime','goalieLateralReach','goalieLateralHold','goalieSaveDrop','goaliePostBlend']){
    if(Number.isFinite(result[key])&&Number.isFinite(next[key]))result[key]=mix(result[key],next[key],t);
  }
  if(result.motion34&&result.edge34&&next.edge34){
    const from=result.edge34,to=next.edge34;
    for(const key of ['clock33','speed','rate','amp','angular','lunge','back','tilt','lat','ready','coast','pivot','decel','yaw0','yaw1']){
      from[key]=mix(from[key],to[key],t);
    }
    const d=to.cycle-from.cycle;
    from.cycle=(1+from.cycle+t*(d-Math.round(d)))%1;
    from.travel=angleMix(from.travel,to.travel,t);
    // Interpolate the recorded pose, not a second run of stride dynamics.
    const w=from.weight47, n=to.weight47;
    if(w&&n){
      if(Number.isFinite(w.launch)&&Number.isFinite(n.launch))w.launch=mix(w.launch,n.launch,t);
      if(w.brace74||n.brace74)w.brace74=mix(w.brace74||0,n.brace74||0,t);
      if(w.checkExit74||n.checkExit74)w.checkExit74=mix(w.checkExit74||0,n.checkExit74||0,t);
      for(const field of ['shift','bank','lean','left','compress','blend','cross','arc','incline','transfer'])
        w[field]=mix(w[field],n[field],t);
      for(let k=0;k<2;k++){
        const f=w.feet[k],g=n.feet[k];
        for(const field of ['x','y','z','X','Z','drive','pick'])f[field]=mix(f[field],g[field],t);
        f.holdX76=mix(f.holdX76||0,g.holdX76||0,t);
        f.holdZ76=mix(f.holdZ76||0,g.holdZ76||0,t);
        f.yaw=angleMix(f.yaw,g.yaw,t);
      }
      const gap=Math.min(w.feet[0].y,w.feet[1].y);
      for(const f of w.feet)f.y-=gap;
    }
  }
  if(result.keeper68&&next.keeper68){
    const from=result.keeper68,to=next.keeper68;
    // Inactive targets can be stale. Fade in each new arm at its own
    // recorded destination, never through the opposite hand or the origin.
    if(!from.meet&&to.meet){from.markX=to.markX;from.markY=to.markY;from.markZ=to.markZ;}
    if(!from.deflect&&to.deflect){from.deflectX=to.deflectX;from.deflectY=to.deflectY;from.deflectZ=to.deflectZ;}
    for(const key of Object.keys(result.keeper68)){
      if(key.startsWith('secondary')||key==='ricochetMask72'||key==='lead'||key==='contact70'||key==='toi71'||key==='part71'||!Number.isFinite(next.keeper68[key]))continue;
      const a=result.keeper68[key],b=next.keeper68[key];
      result.keeper68[key]=key==='angle'?angleMix(a,b,t):mix(a,b,t);
    }
  }
  if(result.motion33){
    for(const key of ['irStep','handle33'])if(Number.isFinite(result[key])&&Number.isFinite(next[key])){
      const d=next[key]-result[key];
      result[key]=(1+result[key]+t*(d-Math.round(d)))%1;
    }
    for(const key of ['clock33','edge33','peek33','shift33','cross33','back33','brake33','set33','stance33','single33','goalStep33','drive33','bump33','irReach','irGlide','stickShift','carry57','catchYaw57','catchReach57'])
      if(Number.isFinite(result[key])&&Number.isFinite(next[key]))result[key]=mix(result[key],next[key],t);
  }
  for(const key of ['heading','actionAimHeading']){
    if(Number.isFinite(result[key])&&Number.isFinite(next[key]))result[key]=angleMix(result[key],next[key],t);
  }
  if(result.action===next.action&&result.actionDuration===next.actionDuration&&
    Number.isFinite(result.actionTimer)&&Number.isFinite(next.actionTimer)){
    result.actionTimer=mix(result.actionTimer,next.actionTimer,t);
  }
}

// Between two 90 Hz poses the puck can hit two surfaces. Interpolating
// straight to the end of the tick would skip the turn and miss both hits.
// Preserve the times and points measured by the live simulation.
function interpolateSave72(puck,frame,t,span){
 if(t<=0||span>1/90+1e-7||puck.owner)return;
 const g=frame.players.find(g=>g.goalie&&(g.keeper68?.part71>0||g.keeper68?.secondary72>0));
 if(!g)return;
 const k=g.keeper68;
 const first=k.part71&&g.saveTarget;
 let a=puck,b=frame.puck,start=0,end=1;
 if(first){
  if(t<=k.toi71){b=first;end=k.toi71}
  else {a=first;start=k.toi71}
 }
 if(k.secondary72&&t>=start&&k.secondaryTime72<=end){
  const second={x:k.secondaryX72,y:k.secondaryY72,z:k.secondaryZ72};
  if(t<=k.secondaryTime72){b=second;end=k.secondaryTime72}
  else {a=second;start=k.secondaryTime72}
 }
 if(a===puck&&b===frame.puck)return;
 const f=clamp((t-start)/Math.max(1e-10,end-start),0,1);
 return {x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),z:mix(a.z,b.z,f)};
}

export class GoalReplay {
  constructor(options={}){
    this.sampleHz=clamp(finite(options.sampleHz,20),10,60);
    this.historySeconds=clamp(finite(options.historySeconds,5),1,15);
    this.beforeGoal=clamp(finite(options.beforeGoal,3.5),0,this.historySeconds);
    this.afterGoal=clamp(finite(options.afterGoal,.5),0,1.5);
    this.delay=Math.max(this.afterGoal,finite(options.delay,.7));
    this.playbackRate=clamp(finite(options.playbackRate,1),.25,2);
    this.cinematicRate=clamp(finite(options.cinematicRate,.5),.25,1);
    const modes=(options.angles||['attack','goal']).filter(mode=>ANGLES[mode]);
    this.angles=modes.length?modes:['attack','goal'];
    this.clear();
  }

  get active(){return this._active;}
  get pending(){return Boolean(this._pending);}
  get bufferedFrames(){return this._frames.length;}
  get debug(){return {clock:this._clock,bufferedFrames:this._frames.length,
    firstTime:this._frames[0]?.time??null,lastTime:this._frames.at(-1)?.time??null,
    active:this.active,pending:this.pending,clipStart:this._clip?.start??null,
    clipEnd:this._clip?.end??null,goalTime:this._clip?.goalTime??this._pending?.goalTime??null};}

  clear(){
    this._frames=[];this._clock=0;this._nextSample=0;this._active=false;
    this._pending=null;this._clip=null;this._elapsed=0;this._lastAngle=-1;
    this._seenGoals=new Set();this._view=this._inactive();
  }

  _inactive(){return {active:false,pending:Boolean(this._pending),state:null,camera:null,
    label:'',progress:0,angleIndex:-1,angleCount:this.angles.length,sampleTime:null};}

  _record(state){
    const frame={time:this._clock,state:copy(state)};
    const last=this._frames.at(-1);
    if(last&&Math.abs(last.time-frame.time)<1e-8)this._frames[this._frames.length-1]=frame;
    else this._frames.push(frame);
    const cutoff=this._clock-this.historySeconds;
    // Retain one bracketing sample for smooth playback at the cutoff.
    while(this._frames.length>2&&this._frames[1].time<cutoff)this._frames.shift();
    // Normally 20 observations per second. Near a flying puck we may
    // retain the full physics cadence for the duration of a scramble.
    const maximum=Math.ceil(this.historySeconds*Math.max(90,this.sampleHz))+5;
    if(this._frames.length>maximum)this._frames.splice(0,this._frames.length-maximum);
  }

  capture(state,dt=0){
    if(this._active||!state?.puck||!Array.isArray(state.players)||state.paused)return false;
    this._clock+=Math.max(0,finite(dt));
    if(this._clock+1e-8<this._nextSample&&this._frames.length){
      // An impact can start and finish between two ordinary 20 Hz samples.
      // Keep that simulation tick without resetting the regular cadence.
      const q=state.puck;
      const flight=state.phase==='playing'&&!q.owner&&Math.abs(q.x)>RINK.goalLineX-6;
      if(!state.players.some(g=>g.goalie&&g.keeper68&&(
         g.keeper68.contact70===1||g.keeper68.part71>0||g.keeper68.secondary72>0||
         (flight&&Math.abs(q.x-g.x)<1.9&&Math.abs(q.z-g.z)<1.9))))return false;
      this._record(state);
      return true;
    }
    this._record(state);
    // A slow/tab-suspended frame stores only the measured state at its real time;
    // it does not fabricate intermediate observations to fill the gap.
    const interval=1/this.sampleHz;
    this._nextSample+=(Math.floor(Math.max(0,this._clock-this._nextSample)/interval)+1)*interval;
    return true;
  }

  onGoal(state){
    if(!state?.puck||!Array.isArray(state.players)||this.active||this.pending)return false;
    if(state.event?.type!=='goal'&&state.phase!=='goal')return false;
    const team=state.event?.team||Object.keys(state.score||{}).find(t=>
      (state.score[t]||0)>(this._frames.at(-1)?.state.score?.[t]||0))||state.playerTeam||'RUS';
    const key=`${state.period}:${state.event?.id}:${team}:${state.score?.RUS}:${state.score?.CAN}`;
    if(this._seenGoals.has(key))return false;
    this._seenGoals.add(key);
    this._record(state); // exact scoring frame, even between 20 Hz samples
    const side=Math.sign(finite(state.event?.goalX,finite(state.event?.goalSide,finite(state.lastGoal?.goalX,
      finite(state.attack?.[team],finite(state.puck.x,1))))))||1;
    const scorerId=this._findScorer(state,team),scorer=state.players.find(p=>p.id===scorerId);
    this._pending={elapsed:0,goalTime:this._clock,team,side,
      goalEvent:copy(state.event),scorerId,viewSide:finite(scorer?.z)<0?-1:1};
    return true;
  }

  _findScorer(state,team){
    const explicit=state.scorerId||state.goalCelebration?.scorerId||state.lastGoal?.scorerId;
    if(explicit)return explicit;
    const named=state.scorer&&state.players.find(p=>p.team===team&&
      (p.lastName===state.scorer||p.name===state.scorer));
    if(named)return named.id;
    for(let i=this._frames.length-1;i>=0;i--){
      const frame=this._frames[i];if(frame.time<this._clock-3.5)break;
      const owner=frame.state.players.find(p=>p.id===frame.state.puck.owner&&p.team===team);
      if(owner)return owner.id;
      const shooter=frame.state.players.find(p=>p.team===team&&['shoot','slapshot'].includes(p.action));
      if(shooter)return shooter.id;
    }
    return state.players.filter(p=>p.team===team&&!p.goalie).sort((a,b)=>
      Math.hypot(a.x-state.puck.x,a.z-state.puck.z)-Math.hypot(b.x-state.puck.x,b.z-state.puck.z))[0]?.id??null;
  }

  _start(){
    const pending=this._pending,last=this._frames.at(-1);
    if(!pending||!last){this.skip();return;}
    const start=Math.max(this._frames[0].time,pending.goalTime-this.beforeGoal);
    const end=Math.max(start,Math.min(last.time,pending.goalTime+this.afterGoal));
    const frames=this._frames.filter((f,i)=>f.time<=end+1/this.sampleHz&&
      (f.time>=start||this._frames[i+1]?.time>=start));
    const angleRates=this.angles.map(mode=>mode==='cinematic'?this.cinematicRate:this.playbackRate);
    this._clip={...pending,start,end,frames,angleRates,
      angleDurations:angleRates.map(rate=>Math.max(.6,(end-start)/rate))};
    this._pending=null;this._active=true;this._elapsed=0;this._lastAngle=-1;
  }

  lineClip(state,point){
    // Share immutable recorded states with the regular replay. Never scrub
    // across a stoppage, an earlier faceoff or a change of period.
    const end=this._clock+1/90,frames=[];
    for(let i=this._frames.length-1;i>=0;i--){
      const f=this._frames[i];
      if(f.state.phase!=='playing'||f.state.period!==state.period||end-f.time>.82)break;
      frames.unshift(f);
    }
    const exact=copy(state);
    Object.assign(exact.puck,{x:point.x,y:point.y,z:point.z});
    frames.push({time:end,state:exact});
    return {start:frames[0].time,end,frames};
  }

  _sample(time,frames=this._clip.frames){
    let index=0;
    while(index+1<frames.length&&frames[index+1].time<=time+1e-9)index++;
    const a=frames[index],b=frames[index+1];
    const state=copy(a.state);
    if(b&&b.time>a.time){
      const t=clamp((time-a.time)/(b.time-a.time),0,1);
      const nextPlayers=new Map(b.state.players.map(p=>[p.id,p]));
      for(const p of state.players)interpolateEntity(p,nextPlayers.get(p.id),t);
      const contact=interpolateSave72(state.puck,b.state,t,b.time-a.time);
      interpolateEntity(state.puck,b.state.puck,t);
      if(contact)Object.assign(state.puck,contact);
      if(state.phase===b.state.phase){
        for(const key of ['phaseTimer','timeLeft'])if(Number.isFinite(state[key])&&Number.isFinite(b.state[key]))state[key]=mix(state[key],b.state[key],t);
      }
    }
    state.paused=false;
    return state;
  }

  _camera(state,mode,cut,progress=0){
    const {side,scorerId}=this._clip,puck=state.puck;
    const skater=state.players.find(p=>p.id===scorerId)||state.players.find(p=>p.team===this._clip.team&&!p.goalie);
    const px=finite(puck.x),pz=finite(puck.z),sx=finite(skater?.x,px),sz=finite(skater?.z,pz);
    const viewingSide=this._clip.viewSide;
    let position,target,fov;
    if(mode==='attack'){
      position=[clamp(sx-side*7.4,-24,24),4.0,clamp(sz+viewingSide*4.6,-10.4,10.4)];
      target=[mix(sx,px,.7),.65,mix(sz,pz,.65)];fov=58;
    }else if(mode==='goal'){
      // Always on the ice/front side of the goal line, outside opaque net backs.
      position=[side*(RINK.goalLineX-7),5.2,viewingSide*9.8];
      target=[mix(px,side*RINK.goalLineX,.36),.65,pz*.42];fov=58;
    }else if(mode==='cinematic'){
      // The recorded actor and puck drive the focus; a small smooth arc moves
      // on the ice side of the goal without touching the simulation state.
      const u=clamp(progress,0,1),ease=u*u*(3-2*u),angle=-.42+.84*ease;
      const fx=clamp(mix(sx,px,.35),-25,25),fz=clamp(mix(sz,pz,.35),-9,9);
      position=[clamp(fx-side*5.6*Math.cos(angle),-24,24),3.4+.55*ease,clamp(fz+viewingSide*(4.2+2.4*Math.sin(angle)),-11.5,11.5)];
      target=[mix(sx,px,.55),.85,mix(sz,pz,.55)];fov=46;
    }else{
      position=[clamp(px-side*6,-19,19),24,5.5];
      target=[clamp(px,-26,26),0,pz*.28];fov=56;
    }
    return {position,target,fov,cut,mode};
  }

  update(dt=0){
    dt=Math.max(0,finite(dt));
    if(this._pending){
      this._pending.elapsed+=dt;
      if(this._pending.elapsed+1e-8>=this.delay)this._start();
      else return this._view=this._inactive();
      // Begin with the first recorded frame, not one dt into the replay.
      dt=0;
    }
    if(!this._active)return this._view=this._inactive();
    this._elapsed+=dt;
    const durations=this._clip.angleDurations,total=durations.reduce((sum,value)=>sum+value,0);
    if(this._elapsed>=total){this.skip();return this._view;}
    let angleIndex=0,local=this._elapsed;
    while(angleIndex<durations.length-1&&local>=durations[angleIndex]){local-=durations[angleIndex];angleIndex++;}
    const duration=durations[angleIndex],rate=this._clip.angleRates[angleIndex];
    const sampleTime=Math.min(this._clip.end,this._clip.start+local*rate);
    const state=this._sample(sampleTime),cut=angleIndex!==this._lastAngle;
    this._lastAngle=angleIndex;
    state.replay={time:sampleTime,goalTime:this._clip.goalTime,angleIndex,
      goalEvent:copy(this._clip.goalEvent),cut};
    return this._view={active:true,pending:false,state,
      camera:this._camera(state,this.angles[angleIndex],cut,local/duration),
      label:`ПОВТОР · ${ANGLES[this.angles[angleIndex]]} · ${angleIndex+1}/${this.angles.length}`,
      progress:clamp(this._elapsed/total,0,1),angleIndex,angleCount:this.angles.length,
      sampleTime,goalTime:this._clip.goalTime,clipStart:this._clip.start,clipEnd:this._clip.end,
      playbackRate:rate};
  }

  skip(){
    const hadReplay=this.active||this.pending;
    this._active=false;this._pending=null;this._clip=null;this._elapsed=0;this._lastAngle=-1;
    // Keep the dedupe set but don't let a later goal replay this old stoppage.
    if(hadReplay){this._frames=[];this._nextSample=this._clock;}
    this._view=this._inactive();return hadReplay;
  }
}

export function createGoalReplay(options){return new GoalReplay(options);}
