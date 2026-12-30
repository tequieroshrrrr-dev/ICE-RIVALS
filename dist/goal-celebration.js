import {RINK} from './rink.js';
import {planHug74,moveHug74} from './goal-celebration-hug74.js';
import {BENCH_LAYOUT,GOAL_CELEBRATION as T,celebrationBenchSeats} from './goal-celebration-layout.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),finite=(x,f=0)=>Number.isFinite(x)?x:f;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));

// The scorer has the full overhead salute. Stagger the unit's shorter
// responses on its existing route, and leave space for nearby skaters.
function salute(c,part,p,players,dt){
  if(p.id===c.scorerId)return smooth(c.elapsed/.30)*(1-smooth((c.elapsed-1)/.4));
  const t=c.elapsed-.09-.085*part.index;
  if(t<=0||t>=1.5)return 0;
  let room=1.52;
  for(const q of players.values())if(q!==p)room=Math.min(room,Math.hypot(q.x-p.x,q.z-p.z));
  const peak=part.index%2?.72:.63;
  const wave=smooth(t/.37)*(1-smooth((t-.68)/.46));
  const target=part.stage==='approach'?peak*wave*smooth((room-.91)/.61):0;
  const prev=p.celebration.raiseWeight;
  return prev+clamp(target-prev,-dt*2.8,dt*2.8);
}

/** A stoppage owns only its scoring on-ice unit. No swaps or puck ownership. */
export function beginGoalCelebration(state,{team,scorerId,roster=[]}={}){
  clearGoalCelebration(state);
  if(!state||state.shootout||!BENCH_LAYOUT[team])return null;
  const unit=(state.players||[]).filter(p=>p.team===team&&!p.goalie&&p.position!=='G');
  if(!unit.length)return null;
  const scorer=unit.find(p=>p.id===scorerId)||unit.slice().sort((a,b)=>Math.hypot(a.x-state.puck.x,a.z-state.puck.z)-Math.hypot(b.x-state.puck.x,b.z-state.puck.z))[0];
  unit.sort((a,b)=>(a===scorer?-1:b===scorer?1:0)||String(a.id).localeCompare(String(b.id)));
  const seats=celebrationBenchSeats(state,team,roster).sort((a,b)=>a.contact.x-b.contact.x),layout=BENCH_LAYOUT[team];
  const first=seats[0]?.contact.x??layout.x-3.9,last=seats.at(-1)?.contact.x??layout.x+3.9;
  const celebration=state.goalCelebration={active:true,complete:false,skipped:false,team,scorerId:scorer.id,elapsed:0,seats,benchWeights:{},contacts:[],entryX:first-1.25,endX:last+1.1,participants:unit.map((p,index)=>({playerId:p.id,index,stage:p===scorer?'raise':'approach',passed:[],done:false,avoid:Math.abs(p.x)>24&&Math.abs(p.z)<2.7?{x:Math.sign(p.x)*24,z:(Math.sign(p.z)||1)*3.4}:null}))};
  for(const p of unit){p.benchVaultUntil=0;p.faceoffReady=false;p.actionTimer=p.actionDuration=p.actionContact=p.shotCharge=0;p.stickShift=0;p.dekeRecovery=null;p.celebration={active:true,kind:'goal',role:p===scorer?'scorer':'line',stage:p===scorer?'raise':'approach',elapsed:0,raiseWeight:0,fistWeight:0};}
  celebration.hug=planHug74(state,unit,celebration.entryX);
  if(celebration.hug)for(const part of celebration.participants){
    part.lane={x:celebration.entryX-part.index*T.spacing,z:T.railZ+2.0};
  }
  return celebration;
}

function move(p,target,speed,dt){
  const dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz),acceleration=23;
  const desired=Math.min(speed,Math.sqrt(2*acceleration*distance)),nx=distance>1e-6?dx/distance:0,nz=distance>1e-6?dz/distance:0;
  let vx=finite(p.vx),vz=finite(p.vz),dvx=nx*desired-vx,dvz=nz*desired-vz,change=Math.hypot(dvx,dvz),step=acceleration*dt;
  if(change>step){dvx*=step/change;dvz*=step/change;}vx+=dvx;vz+=dvz;
  let mx=vx*dt,mz=vz*dt;
  if(distance<.09||Math.hypot(mx,mz)>=distance&&mx*dx+mz*dz>0){mx=dx;mz=dz;}
  p.x=clamp(p.x+mx,-RINK.halfLength+.55,RINK.halfLength-.55);p.z=clamp(p.z+mz,-RINK.halfWidth+.55,RINK.halfWidth-.55);
  p.vx=dt>0?mx/dt:0;p.vz=dt>0?mz/dt:0;
  const moving=Math.hypot(p.vx,p.vz),desiredHeading=moving>.12?Math.atan2(p.vz,p.vx):p.heading;
  p.heading+=clamp(angle(desiredHeading-p.heading),-3.8*dt,3.8*dt);
  p.action=moving>.3?'skate':'idle';p.skateDrive=moving>.3?.55:0;p.skateBrake=distance<.5?.25:0;
  return Math.hypot(target.x-p.x,target.z-p.z)<.13;
}

/** Called in the native fixed-step goal branch. Returns true only at route end. */
export function updateGoalCelebration(state,dt,skatingStates){
  const c=state?.goalCelebration;if(!c?.active||c.complete||state.shootout)return !!c?.complete;
  if(state.paused||!Number.isFinite(dt)||dt<=0)return false;
  c.elapsed+=dt;const players=new Map(state.players.map(p=>[p.id,p]));
  for(const part of c.participants){
    const p=players.get(part.playerId);if(!p){part.done=true;continue;}
    const oldX=p.x,previous=c.participants[part.index-1],lead=previous&&players.get(previous.playerId),staging={x:c.entryX-part.index*T.spacing,z:T.railZ};
    if(part.stage==='raise'&&c.elapsed>=T.raiseSeconds)part.stage='approach';
    const hug=moveHug74(c,part,p,dt);
    if(!hug){
      if(part.stage==='raise')move(p,{x:p.x,z:p.z},0,dt);
      else if(part.stage==='approach'){
        if(part.avoid){if(move(p,part.avoid,T.approachSpeed,dt))part.avoid=null;}
        else if(part.lane){if(move(p,part.lane,T.approachSpeed,dt))part.lane=null;}
        else if(move(p,staging,T.approachSpeed,dt))part.stage='queue';
      }else if(part.stage==='queue'){
        move(p,staging,1.5,dt);
        if(!previous||['rail','exit','done'].includes(previous.stage))part.stage='rail';
      }else if(part.stage==='rail'){
        const limited=previous&&!['exit','done'].includes(previous.stage),limit=limited?Math.max(staging.x,(lead?.x??staging.x)-T.spacing):c.endX;
        move(p,{x:Math.min(c.endX,limit),z:T.railZ},T.railSpeed,dt);
        // Crossing the actual seated teammate's coordinate is the event. A
        // timer alone never counts a fist bump, and every player crosses all.
        if(Math.abs(p.z-T.railZ)<.10)for(const seat of c.seats)if(!part.passed.includes(seat.playerId)&&oldX<=seat.contact.x&&p.x>=seat.contact.x){
          part.passed.push(seat.playerId);c.contacts.push({playerId:p.id,benchPlayerId:seat.playerId,at:c.elapsed,x:p.x,z:p.z,target:{...seat.contact}});
        }
        if(p.x>=c.endX-.12)part.stage='exit';
      }else if(part.stage==='exit'){
        // Fan out from the end of the bench. Parallel destinations on one
        // line made each follower skate through the previous player's stop.
        const a=.51+.35*part.index;
        if(move(p,{x:c.endX+3.6*Math.cos(a),z:T.railZ+3.6*Math.sin(a)},3.8,dt)){part.stage='done';part.done=true;p.vx=p.vz=p.skateDrive=p.skateBrake=0;p.action='idle';}
      }else{p.vx=p.vz=p.skateDrive=p.skateBrake=0;p.action='idle';}
    }
    const nearest=c.seats.reduce((best,s)=>!best||Math.abs(s.contact.x-p.x)<Math.abs(best.contact.x-p.x)?s:best,null);
    const rail=part.stage==='rail',fistWeight=rail?smooth((p.x-(c.seats[0]?.contact.x??c.entryX)+1.2)/.65):part.stage==='exit'?1-smooth((p.z-T.railZ)/.8):0;
    p.celebration={active:true,kind:'goal',role:p.id===c.scorerId?'scorer':'line',stage:part.stage,elapsed:c.elapsed,raiseWeight:salute(c,part,p,players,dt),fistWeight,contactTarget:nearest?{...nearest.contact}:null,benchPlayerId:nearest?.playerId,passed:part.passed.length};
    if(hug)p.celebration.hug=hug;
    if(rail){p.gazeYaw=-Math.PI/2;p.heading+=clamp(angle(-p.heading),-3.8*dt,3.8*dt);}else p.gazeYaw=p.heading;
    skatingStates?.update(p,dt,{enabled:true});
  }
  for(const seat of c.seats){
    const ready=c.participants.some(part=>{const p=players.get(part.playerId);return p&&!part.done&&['approach','queue','rail','exit'].includes(part.stage)&&Math.abs(p.x-seat.contact.x)<3.1&&Math.abs(p.z-T.railZ)<2;});
    const old=c.benchWeights[seat.playerId]||0;c.benchWeights[seat.playerId]=clamp(old+clamp((ready?1:0)-old,-dt*4,dt*4),0,1);
  }
  c.complete=c.participants.every(p=>p.done);if(c.complete)c.active=false;
  return c.complete;
}

export function clearGoalCelebration(state){
  if(!state)return;
  for(const p of [...state.players||[],...state.bench||[]])if(p.celebration){delete p.celebration;p.vx=p.vz=p.skateDrive=p.skateBrake=0;p.action='idle';}
  state.goalCelebration=null;
}
export function skipGoalCelebration(state){
  const c=state?.goalCelebration;if(!c)return false;
  c.active=false;c.complete=true;c.skipped=true;c.benchWeights={};
  for(const p of state.players||[])if(p.celebration){delete p.celebration;p.vx=p.vz=p.skateDrive=p.skateBrake=0;p.action='idle';}
  return true;
}
