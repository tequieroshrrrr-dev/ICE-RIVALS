import {keeperKeys68} from './keeper68.js';
import {step47} from './live47.js';
import {freeSprint57} from './free-sprint57.js';
import {step34} from './edges34.js';
import {step33,contact33} from './stride33.js';
import {HOLD_SECONDS} from './goalie-hold.js';
import {profiles} from './assets/ir40/profiles.js';
import {contacts} from './assets/ir40/contact.js';
const swaps={'rus-bobrovsky':8478009,'rus-8484984':8483525,'rus-8480893':8481617,'rus-8481716':8482177,'rus-8481604':8481721,'rus-8481014':8482100};
const skill={Vasilevskiy:92,Shesterkin:91,Sorokin:88,Thompson:87,Binnington:85,Kuemper:84};
export function roster40(teams,r33=false,r34=false,r47=false){
 r34=r34||r47;
 const replace=id=>swaps[id] ? "rus-"+swaps[id] : id;
 for(const team of Object.values(teams)){
  team.lines=team.lines.map(line=>line.map(replace));
  team.defensePairs=team.defensePairs.map(pair=>pair.map(replace));
  team.goalies=team.goalies.map(replace);
 }
 for(const team of Object.values(teams))for(const p of team.players){
  const id=swaps[p.id]||p.nhlId,r=profiles[id];if(!r)continue;
  if(swaps[p.id]){
   const portrait=r.key==='Sorokin'?'./assets/player-database/8478009.png':'./assets/ir40/'+r.key+'.png';
   Object.assign(p,{id:'rus-'+id,nhlId:id,name:r.name,lastName:r.key.toUpperCase(),englishName:r.key,portrait,headshotSource:portrait,club:'RUS',profile:'https://www.nhl.com/player/'+id,weightKG:null,source:'ICE RIVALS R40',selection:'R40'});
  }
  const s=r.stick_profile;
  Object.assign(p,{kit:r.stick_profile.team==='Russia'?'home':'away',ir40:id,number:r.number,heightCM:s.height,shootsCatches:r.hand,stick:{...p.stick,model:s.model,lengthMM:s.length_mm,flex:s.flex,bladePattern:s.curve,profile:s.code,tape:s.blade_tape,verified:false}});
  if(r33||r34)p.motion33=true;
  if(r34)p.motion34=true;
  if(r47&&!team.goalies.includes(p.id))p.motion47=true;
  if(skill[r.key])p.goalieSkills={reaction:skill[r.key]/100,mobility:skill[r.key]/100,composure:skill[r.key]/100};
 }
}
const clamp=v=>Math.min(1,Math.max(0,v));
export function enabled(p){
 return !(p.faceoffReady&&!p.goalie&&(!p.motion33||p.drawRole==='C'))&&p.ir40&&profiles[p.ir40]&&!p.celebration&&!p.irVault&&!p.stun&&!p.dekeRecovery&&!p.vault&&!['deke','check','hit','block','poke','faceoff','fall','celebrate'].includes(p.action)&&(!p.stick?.shootsCatches||p.stick.shootsCatches===profiles[p.ir40].hand);
}
// One phase per left/right pair. Keep it in simulation time so replays,
// puck contact and the visual rig sample the same point in the push.
function strideClock(p,dt,speed,profile){
 const smooth=u=>{u=clamp(u);return u*u*(3-2*u);};
 const chase=(x,target,tau)=>x+(target-x)*(-Math.expm1(-dt/tau));
 const drive=smooth(((p.skateDrive??1)-.04)/.22);
 const brake=clamp(p.skateBrake||0);
 p.irPaceLag=chase(p.irPaceLag??speed,speed,.095);
 const accel=(speed-p.irPaceLag)/.095;
 const effort=drive*(1-brake)*smooth(speed/1.15);
 const burst=clamp(accel/10)*effort;
 const pace=clamp(speed/8.7);
 // Short quick pushes on launch, longer reaches as speed builds.
 const fresh=p.motion33?(p.stamina??1):1;
 const rate=profile.freq*(.34+.83*pace+.17*burst)*effort*(.9+.1*fresh);
 const reach=effort*(.27+.58*pace+.12*burst)*(p.motion33?(.86+.14*fresh)*(.92+.4*(profile.stride-.25)):1);
 const old=p.irCadence||0;
 p.irCadence=chase(old,rate,rate>old?.085:.12);
 p.irReach=chase(p.irReach||0,reach,reach>(p.irReach||0)?.105:brake>.3?.08:.115);
 p.irGlide=chase(p.irGlide||0,smooth(speed/3.8)*(1-.5*brake),speed<.5?.08:.14);
 p.irStep=((p.irStep??((p.number||0)*.127%1))+dt*(old+p.irCadence)*.5)%1;
}
// Slow slightly at edge transfer, then recover the free skate. The last
// authored frame has a different stick offset, so wrap onto frame zero.
function pushSamples(step,weight,out){
 const phase=step-.24*Math.sin(4*Math.PI*step)/(4*Math.PI);
 const f=phase*16,k=Math.floor(f),u=f-k,v=1-u;
 // Periodic cubic B-spline, non-negative and continuous across the seam.
 const weights=[v*v*v,4-6*u*u+3*u*u*u,4-6*v*v+3*v*v*v,u*u*u];
 for(let j=0;j<4;j++)out.push([17+((k+j+15)%16),weight*weights[j]/6]);
}
export function tick40(p,dt,state){
 const speed=Math.hypot(p.vx,p.vz),profile=profiles[p.ir40].trace;
 if(p.motion47&&!p.goalie){
  // Integrate here, not in draw40. Replays, cuts, and dropped render
  // frames retain the same off-puck stick height at a given match tick.
  // A poke breaks contact during the physics step. Remember the last
  // observed target for the return stroke, including in replay snapshots.
  if(p.action==='poke'&&!p.actionReleased&&state?.puck){
   const q=state.puck;p.pokeAim75={x:q.x,z:q.z};
  }else if(p.pokeAim75&&p.action!=='poke')p.pokeAim75=null;
  const room=freeSprint57(p,state);
  const target=room*clamp((speed-1.55)/4.15);
  const start=p.liftProgress57||0;
  const engaged=p.id===state?.puck?.owner||p.action!=='skate'||state?.phase!=='playing';
  const ramp=engaged?0:Math.max(start-dt*6.4,Math.min(start+dt*3.3,target));
  p.liftProgress57=ramp;
  p.carry57=ramp*ramp*(3-2*ramp);
  // Measure the actual held time, independent of capped shot power. Save
  // it through the first part of the swing for an immediate release.
  if(p.action==='windup'){
   if(p.irLoad57?.id!==p.skillWindupId||!p.irLoad57)p.irLoad57={id:p.skillWindupId,age:0};
   p.irLoad57.age=Math.min(.23,p.irLoad57.age+dt);
  }else if(p.irLoad57&&p.action!=='slapshot')p.irLoad57=null;
 }
 if(p.motion33)step33(p,dt,profile,speed,state);
 if(p.motion34&&!p.goalie){
  const previous=p.edge34;
  step34(p,dt,profiles[p.ir40]);
  if(p.motion47)step47(p,dt,profiles[p.ir40],previous,state);
 }
 if(!p.goalie)strideClock(p,dt,speed,profile);
 else p.irStep=((p.irStep??(p.number*.127%1))+dt*profile.freq*clamp(speed/4.8))%1;
 const cos=Math.cos(p.heading),sin=Math.sin(p.heading),side=p.vx*sin-p.vz*cos;
 const mode=p.goalie?(speed>2?4:3):((p.irSpeed||0)-speed>dt*10?7:p.vx*cos+p.vz*sin<-.8?5:Math.abs(side)>3?4:Math.abs(side)>1.7?6:speed<3?3:2);
 if(p.motion33&&!p.goalie){p.irSpeed=speed;return;}
 if((p.irTime||0)<=0){p.irMode=mode;p.irTime=mode===2?profile.duration:3.2;}
 p.irTime=Math.max(0,p.irTime-dt);p.irSpeed=speed;
}
export function choose40(p,seed){
 let n=(p.irSeed??(p.ir40^Math.floor(seed*1000)))>>>0;
 n=(Math.imul(n,1664525)+1013904223)>>>0;p.irSeed=n;
 let next=(n>>>8)%5;if(next===p.irVariant)next=(next+1)%5;p.irVariant=next;
}
// Relative hand travel between the first nine captured slapshot keys.
// Resolve the downswing over the time left after any held backswing.
// The final key stays exactly at the release tick.
const strikeTime=[0,.106,.18,.257,.403,.505,.575,.814,1];
// A slapshot without a preceding hold must fit both swings into the
// release window. Get through the top of the backswing a little earlier
// to avoid extending a loaded elbow in the final two frames. The last key
// is the first simulation tick at/after contact, also in a slow replay.
const quickStrike=[0,.106,.18,.257,.373,.464,.524,.777];
// In clip 13 the upper palm travels particularly far between keys 4
// and 5. Borrow time on both sides of this arc. The release window,
// leg drive and the other four authored actions retain their clocks.
const highArc75=[0,.106,.18,.257,.357,.47,.524,.777];
function quickStrikeKey(elapsed,hit,variant){
 const times=variant===0?highArc75:quickStrike;
 const contactTick=Math.ceil(hit*90-1e-9)/90;
 const t=Math.max(0,elapsed)/hit;
 let j=0;
 while(j<7&&times[j+1]<t)j++;
 const end=j===7?contactTick/hit:times[j+1];
 const f=clamp((t-times[j])/(end-times[j]));
 // The last shaft rotation travels farther per degree at the lower
 // glove. Ease out before the planted key, keeping the release pose exact.
 return (j+f+(j===7?.2*f*(1-f):0))/16;
}
function strikeKey(start,t){
 const frame=start*16,i=Math.floor(frame);
 const a=strikeTime[i]+(frame-i)*(strikeTime[i+1]-strikeTime[i]);
 const now=a+(1-a)*t;
 let j=i;
 while(j<7&&strikeTime[j+1]<now)j++;
 return (j+(now-strikeTime[j])/(strikeTime[j+1]-strikeTime[j]))/16;
}
function ownReboundReturn(p){
 if(!p.actionReleased||p.action!=='shoot'||p.shotVariant!=='backhand'||
    !Number.isFinite(p.load33?.recovery64))return 0;
 return clamp((p.load33.recovery64-p.actionTimer)/.12);
}
// Hold the contact key for one physics step. Keep following the puck
// briefly, then recover over the whole free interval instead of unwinding
// the last third of a cross-body shot in ~100 ms.
function freeReturn(p){
 const duration=Math.max(.001,(p.actionDuration||.42)-(p.actionContact||.11)-.015);
 return clamp(p.actionTimer/duration);
}
export function backhandReturn(p){
 const q=freeReturn(p),r=ownReboundReturn(p);
 return Math.max(1-q*(1+.4*(1-q)*(2*q-1)),r*(.55+.45*r*(3-2*r)));
}
// Shared simulation and visual samples. The middle key is the release frame.
export function pose40(p,release=false,legs=false,simulation=false){
 if(p.goalie&&p.keeper68&&!simulation)return keeperKeys68(p.keeper68);
 const speed=Math.hypot(p.vx||0,p.vz||0),move=clamp(speed/4.8),step=p.irStep||0;
 if(p.goalie&&Number.isFinite(p.goalieSaveDrop)&&(p.saveCaught||p.action==='save'||p.drawSet>0||p.goalieReady>.1||p.goalieSaveDrop>.04)){
  const held=p.saveCaught;
  const active=p.action==='save'||held;
  const kind=held?p.coverKind:p.saveType;
  const v=p.irVariant||0,low=kind==='pad'||kind==='butterfly'||(held&&p.coverLow);
  const reach=kind==='glove'?2:kind==='blocker'&&Math.abs((p.saveTarget?.z??p.z)-p.z)>.66?3:low?1:0;
  const clip=!active?13:8+reach*5+(kind==='butterfly'?0:v);
  const elapsed=Math.max(0,(p.actionDuration||0)-(p.actionTimer||0));
  const progress=held?Math.min(1,(HOLD_SECONDS-p.freezeRemaining+elapsed)*5):clamp(elapsed/.21);
  const power=active?progress*(held?1:clamp(p.actionTimer/.34))*(p.saveAnticipating?.6:1):0;
  const ready=Math.max(p.drawSet||0,p.goalieReady||0);
  const bend=clamp(Math.max(p.goalieSaveDrop||0,ready*(p.motion33?.21:.32),(p.drawSet||0)*(p.motion33?.26:.46),low?power:0));
  const glove=reach===2||reach===3;
  const contact=glove?power:Math.max(power,bend);
  const base=glove?bend:0;
  const w=held&&reach===3?Math.max(0,1-(HOLD_SECONDS-p.freezeRemaining)/.6):1;
  const i=clip*17,depth=contact*8*w,k=Math.floor(depth);
  return [[i+k,(1-depth+k)*(1-base)],[i+k+1,(depth-k)*(1-base)],[13*17+8,base]];
 }
 const kind=p.action==='save'?({butterfly:0,pad:1,glove:2,blocker:3}[p.saveType]??1):p.action==='pass'?2:p.action==='slapshot'||p.action==='windup'?1:p.action==='shoot'?(p.shotVariant==='backhand'?3:0):-1;
 const mode=p.irMode||2,progress=clamp(1-(p.irTime??3.2)/(mode===2?profiles[p.ir40].trace.duration:3.2));
 const w=Math.sin(progress*Math.PI)**2*move*(p.goalie?.9:mode===2?.37:.56);
 let layers=[[0,0,(1-move)*(1-w)],[1,step,move*(1-w)],[mode,progress,w]];
 if(!p.goalie&&Number.isFinite(p.irReach)){
  // Keep the personal upper-body motion. A second unsynchronised leg
  // clip would lift the support skate halfway through the weight transfer.
  const push=p.irReach,coast=(1-push)*p.irGlide*.28;
  const style=legs||p.motion33?0:w*(.35+.45*push);
  layers=[[0,0,(1-push-coast)*(1-style)],[1,step,push*(1-style)],
   [mode,progress,style]];
  // Both end-of-push poses have two blades down. Balance them for a
  // low, quiet two-foot glide without a residual marching cycle.
  if(coast>0)layers.push([-1,0,coast*(1-style)]);
 }
 if(kind>=0){
  const total=p.actionDuration||.5,elapsed=total-(p.actionTimer||0),hit=p.actionContact||.1;
  // Give the 90 Hz physics tick containing release the contact key.
  const hold=p.motion33?1/90:0;
  const u=p.goalie?clamp(elapsed/total):release?.5:p.action==='windup'?.17:clamp(elapsed<hit?.5*elapsed/hit:.5+.5*Math.max(0,elapsed-hit-hold)/Math.max(.01,total-hit-hold));
  let follow=p.goalie||kind===2?u:u<.5?.5*Math.pow(u*2,[.68,1.22,.93,1.48,.81][p.irVariant||0]):.5+.5*Math.pow(2*u-1,[1.34,.73,1.08,.87,1.6][p.irVariant||0]);
  let strength=p.action==='windup'?clamp((p.motion33?Math.max(elapsed,(p.shotCharge||0)*.22):elapsed)/.09):Math.min(1,u*7,(1-u)*6);
  let loaded=0;
  const quick=p.action==='slapshot'&&!p.irLoad57&&!p.actionReleased;
  if(kind===1&&p.motion47&&!p.goalie&&!release&&!simulation&&!legs&&(u<.5||quick)){
   // Advance to a loaded position along the clip, rather than blending
   // two almost perpendicular shaft matrices. Never replay the skating
   // key between holding the shot and starting the downswing.
   const held=p.action==='windup';
   const t=held?0:clamp(elapsed/hit);
   const load=clamp((p.irLoad57?.age??(held?elapsed:0))/.23);
   const start=.289*load;
   follow=quick?quickStrikeKey(elapsed,hit,p.irVariant||0):strikeKey(start,t);
   strength=clamp(follow/.096);
   loaded=held?1:load*clamp(1-t/.46);
  }
  // Bring the stick down as the shooter gathers their own rebound.
  // Both the simulated pocket and the visual grip use the same return.
  // Preserve the real release key, including any subsequent second shot.
  if(!release&&kind===3){
   if(p.motion47&&p.actionReleased&&p.load33?.action===p.action){
    follow=.5+.18*(1-freeReturn(p));
    strength=Math.min(strength,1-backhandReturn(p));
   }else{
    const r=ownReboundReturn(p);
    strength=Math.min(strength,1-r*(.55+.45*r*(3-2*r)));
   }
  }
  layers=layers.map(([c,t,b])=>[c,t,b*(1-strength)]);
  if(loaded)layers.push([13,follow,loaded*strength]);
  layers.push([8+kind*5+(p.irVariant||0),follow,(1-loaded)*strength]);
 }
 const samples=[];
 for(const [clip,t,b] of layers)if(b>0){
  if(clip===-1){samples.push([17,b*.5],[25,b*.5]);continue;}
  if(clip===1&&!p.goalie&&Number.isFinite(p.irReach)){pushSamples(t,b,samples);continue;}
  const frame=16*t,i=Math.min(15,Math.floor(frame)),a=frame-i;
  samples.push([17*clip+i,b*(1-a)],[17*clip+i+1,b*a]);
 }
 return samples;
}
export function twist40(p){
 if(p.goalie)return 0;
 if(p.motion33){
  const load=p.load33;
  if(load&&p.action===load.action){
   const f=p.actionReleased?clamp(1-p.actionTimer/.145):0;
   const sign=profiles[p.ir40].hand==='L'?-1:1;
   const turn=load.turn*(1-f)+f*sign*.86*(p.stickShift||0);
   // Finish unwinding on the same clock as the grip. Leaving residual
   // yaw here snaps both wrists when a new shot replaces the old load.
   const recovery=ownReboundReturn(p);
   if(!recovery)return turn;
   const free=sign*(.86*Math.min(.84,Math.max(-.25,p.stickShift||0))+(p.shift33||0));
   return turn+(free-turn)*recovery;
  }
  return (profiles[p.ir40].hand==='L'?-1:1)*(.86*Math.min(.84,Math.max(-.25,p.stickShift||0))+(p.shift33||0));
 }
 if(!p.stickShift)return 0;
 const grip=profiles[p.ir40].hand==='L'?-1:1;
 return grip*Math.min(.84,Math.max(-.25,p.stickShift))*.86;
}
export function blade40(p,release){
 // Keep physical contacts on the captured trajectory when visual
 // transitions blend the upper body into and out of the release.
 if(p.motion33&&!p.goalie)return contact33(p,release,pose40(p,release,false,true),twist40(p));
 let x=0,z=0;const path=contacts[p.ir40];
 for(const [i,w] of pose40(p,release,false,true)){x+=path[i*2]*w*.001;z+=path[i*2+1]*w*.001;}
 const a=twist40(p);return [x*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-x*Math.sin(a)];
}
