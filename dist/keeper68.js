import {recover72} from './impact72.js';
// IR goalkeepers. A continuous visual pose sampled at the physics tick.
// This controller has no access to the RNG or to collision/possession decisions.
import {followHand70} from './hand-flight70.js';
import {reaction69} from './keeper69.js';
import {HOLD_SECONDS} from './goalie-hold.js';

const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

// Place a controlled outlet on the ice in front of the pads. An outlet
// toward the boards can turn farther than the feet during the short load.
// Aim and velocity after release remain the passer's decision.
export function outlet68(p,dir){
 const base=dir===1?0:Math.PI;
 const a=base+clamp(wrap((p.actionAimHeading??p.heading)-base),-.61,.61);
 return {x:p.x+.69*Math.cos(a),z:p.z+.69*Math.sin(a)};
}

export function stepKeeper68(p,s,dt){
 if(!p.goalie||!p.motion33||!p.ir40||!(dt>0))return;
 const dir=s.attack[p.team],front=dir===1?0:Math.PI;
 const q=s.puck,held=p.saveCaught,passing=p.action==='pass';
 const save=p.action==='save'&&!held,read=save&&p.saveAnticipating;
 const since=held?HOLD_SECONDS-p.freezeRemaining:0;
 const t=passing?Math.max(0,p.actionDuration-p.actionTimer):0;
 const release=passing?Math.max(.05,p.actionContact||.1):.1;
 const outlet=passing?ease(t/release)*ease((release+.22-t)/.22):0;
 const k=p.keeper68??={angle:p.heading,yaw:0,pitch:0,bend:.19,post:0,lean:0,
  sweep:0,feed:0,push:0,reach:0,glove:0,block:0,catchX:0,catchY:0,catchZ:0,
  palmX:0,palmY:0,palmZ:0,close:0,lead:0,up:0,track:0};
 k.secondary72=0;k.secondaryTime72=-1;
 if(p.action!=='save'||p.saveCaught)k.ricochetMask72=0;
 recover72(k,dt);
 k.toi71=-1;k.part71=0;
 function move(key,w,rate,tau=.035){
  const limit=rate*dt;
  k[key]+=clamp((w-k[key])*(-Math.expm1(-dt/tau)),-limit,limit);
  if(Math.abs(w-k[key])<.00001)k[key]=w;
 }
 // Square up during possession, then lead the outlet with the mask. Never
 // rotate the complete rig by the pass aim in a single simulation step.
 const square=held&&!passing?ease((since-.20)/.63):0;
 // On a clean glove catch the vision target stays at the point of impact.
 // Look into the closed pocket first, then pick up the slot as the body
 // squares. Do not lead the pass until its actual aim is known.
 const secured=held&&p.coverKind==='glove';
 const scan=secured?ease((since-.17)/.56):0;
 const flight=!q.owner&&!p.goalieScreened&&q.vx*dir< -4.5&&s.phase==='playing';
 const eta=flight?(p.x+dir*.38-q.x)/q.vx:Infinity;
 const z=q.z+(flight?q.vz*eta:0);
 const incoming=eta>=-.012&&eta<.235&&Math.abs(z)<1.55&&Math.abs(z-p.z)<1.47;
 const follow=incoming?ease((.235-eta)/.1):0;
 const toShot=front-Math.atan2(dir*q.vz,-q.vx*dir);
 const facing=passing&&(held||t<=release+.006)?front+clamp(wrap(p.actionAimHeading-front),-.61,.61):p.heading+wrap(front-p.heading)*square+
  wrap(toShot-p.heading)*follow*.36;
 k.angle+=clamp(wrap(facing-k.angle),-dt*(passing?6.1:4.7),dt*(passing?6.1:4.7));
 k.angle=front+wrap(k.angle-front);
 const cs=Math.cos(k.angle),sn=Math.sin(k.angle);
 const f=p.lookTarget||p.goalieLastSeen;
 const px=held&&passing?Math.cos(p.actionAimHeading)*4:(f?.x??p.x+dir)-p.x;
 const pz=held&&passing?Math.sin(p.actionAimHeading)*4:(f?.z??p.z)-p.z;
 const gaze=px*sn-pz*cs;
 const look=clamp(Math.atan2(gaze,Math.max(.27,px*cs+pz*sn)),-.58,.58);
 const elevation=clamp(Math.atan2(1.38-.4*k.bend-(f?.y||0),Math.max(1.6,Math.hypot(px,pz))),-.15,.37);
 move('yaw',look+(clamp(wrap(k.angle-front),-.37,.37)-look)*(passing?0:scan),5.8,.046);
 move('pitch',elevation+(.092-elevation)*scan,3.6,.062);
 // The drop contains its own head turn. Hand steering back to the
 // authored close save before the puck can enter the collision envelope.
 // A screen freezes the last seen point, never track an invisible puck.
 // The near-post look-back is intentional. Fade out correction for a
 // target behind the goalie's shoulders, even if it is distant.
 const forwardView=f?(f.x-p.x)*cs+(f.z-p.z)*sn:0;
 k.maskAim76=secured?scan*(1-ease(t/release)):ease((forwardView-2.25)/2.35);

 // A visible rising shot gives the hands a chance to meet the puck before
 // contact. Only extrapolate the last fraction of a second of open flight.
 const target=p.saveTarget;
 const alarm=read&&target?ease((2.12-Math.abs(target.z))/.82)*ease((1.84-Math.abs(target.z-p.z))/.65):1;
 const force=save?(read?alarm*.82:ease((p.actionTimer||0)/.26)):0;
 // Intersect the visible trajectory with the front of the current
 // coverage plane. A square goalie and an angled goalie need different
 // forward reach even when the shot has identical rink coordinates.
 const dx=dir*clamp((.433-(z-p.z)*Math.sin(p.heading))/Math.max(.4,dir*Math.cos(p.heading)),-.12,.55);
 const dz=z-p.z+(flight?(dx-dir*.38)*q.vz/q.vx:0);
 const across=incoming?dx*sn-dz*cs:target?(target.x-p.x)*sn-(target.z-p.z)*cs:0;
 const height=incoming?clamp(q.y+q.vy*eta-4.905*eta*eta,.025,1.42):target?.y??.35;
 const side=p.shootsCatches==='R'?-1:1;
 const kind=incoming?(height<.41?'pad':across*side>=0?'glove':'blocker'):held?p.coverKind:p.saveType;
 const urgency=incoming?ease((.235-eta)/.12):0;
 const strength=Math.max(urgency,held?1-outlet:force);
 const low=kind==='pad'||kind==='butterfly';
 const depth=low?1:1-ease((height-.43)/.61);
 const post=(p.goaliePostLocalSide||0)*ease(((p.goaliePostBlend||0)-.12)/.81);
 move('post',post,5.6,.047);
 move('reach',p.goalieLateralReach||0,6,.044);
 const ready=Math.max(p.drawSet||0,p.goalieReady||0,(p.set33||0)*.91);
 const crouch=.025+.215*ready;
 // Coverage deliberately keeps goalieSaveDrop at one throughout possession.
 // A closed catcher with room to pass can nevertheless recover on one skate.
 // Keep the drop for a cover, a contested puck or a post seal. Carry that
 // recovery through release so a stale drop cannot throw him down again.
 const pressure=secured&&s.players?.some(o=>!o.goalie&&o.team!==p.team&&
   (o.x-p.x)**2+(o.z-p.z)**2<2.5**2);
 k.outletReady76??=0;
 if(secured||passing&&k.outletReady76>0){
  const stand=secured?(!pressure&&!p.coverRequested?ease((since-.32)/.46):0):k.outletReady76;
  move('outletReady76',stand,3.7,.056);
 }else k.outletReady76=0;
 const drop=Math.max((p.goalieSaveDrop||0)*(read?alarm:1),strength*(crouch+(.98-crouch)*depth));
 const loading=Math.max(Math.abs(k.post),Math.abs(k.reach)*.89,
   drop-Math.max(0,drop-.325)*k.outletReady76);
 const goal=clamp(Math.max(crouch,loading,(k.brace||0)*1.3),0,.87);
 const rise=goal<k.bend;
 // Keep the loaded knee from instantly reversing direction on a second puck.
 // The brake acts before the rise, without adding a tick of shot anticipation.
 const before=k.bend;
 move('bend',goal,rise?2.45:4.7,rise?.079:.049);
 const wanted=(k.bend-before)/dt;
 const last=k.bendRate??0,limit=(wanted<last?122:177)*dt;
 k.bendRate=last+clamp(wanted-last,-limit,limit);
 k.bend=clamp(before+k.bendRate*dt,0,.87);
 if(k.bend===.87||k.bend===0)k.bendRate=0;
 // On a recovery bring up the outside skate first. Keep both knees down
 // when the next shot arrives before the rebound has been cleared.
 if(!rise&&k.bend>.55&&(!k.lead||k.up<.003))k.lead=Math.sign(p.goalStep33||across||side);
 move('up',rise&&k.bendRate<0?ease((k.bend-goal)/.24)*ease((k.bend-.22)/.23):0,4,.075);
 const x=clamp(across,-.92,.92);
 move('lean',clamp(.17*x*strength+.128*k.post+.10*k.reach,-.195,.195),1.52,.055);
 move('track',strength,9,.055);
 const close=held?ease((since-.065)/.39):0;
 move('close',close,5,.035);
 const catchWeight=kind==='glove'?strength:0;
 const blockWeight=kind==='blocker'?strength:0;
 move('glove',catchWeight,10,.041);
 move('block',blockWeight,10,.041);
 // Store weighted destinations. A deflection or a second shot can change
 // kind/target instantly without teleporting the visible wrist.
 const curl=k.close;
 const caughtX=clamp(x*side,.105,.76)*(1-curl)+.18*curl;
 const caughtY=clamp(height,.43,1.33)*(1-curl)+(.94-.29*k.bend)*curl;
 move('catchX',(caughtX-.39)*side*catchWeight,2.1,.035);
 move('catchY',(caughtY-.95)*catchWeight,3.8,.037);
 const forward=target?(target.x-p.x)*cs+(target.z-p.z)*sn:.42;
 const depthZ=incoming?clamp(dx*cs+dz*sn,.24,.52):
   read?.414:clamp(forward,.30,.54);
 move('catchZ',((depthZ-.425)*(1-curl)-.10*curl)*catchWeight,3.55,.017);
 move('palmX',(clamp(x*side,-.78,-.20)+.48)*side*blockWeight,2.6,.035);
 move('palmY',(clamp(height,.56,1.21)-.96)*blockWeight,3.2,.039);
 move('palmZ',-.06*blockWeight,1.25,.04);
 const u=clamp(1-(p.goalieStickTimer||0)/.24);
 k.sweep=Math.sin(Math.PI*u)**2*(p.goalieStickTimer>0?1:0);
 k.feed=outlet;
 // Draw the blade behind a descending puck, drive through the release
 // and follow through for a few ticks without lifting the heel.
 k.push=.064*outlet*clamp((t-release)/.032,-1,1);
 const hit=k.hit;
 reaction69(p,s,k,dt,move,incoming,across,height,urgency);
 followHand70(p,s,k,dt,hit);
}

// The original 13 clip is a complete drop. Its end key stays down. Play
// through the same captured path in reverse on recovery, never switch to
// a different full-body save just because the action timer expired.
export function keeperKeys68(k,leg=0){
 let bend=k.bend;
 if(leg){
  const away=Math.max(0,-leg*k.post);
  const first=leg===k.lead?1:-.34;
  bend-=.275*away+.124*first*k.up;
 }
 const f=clamp(bend)*8,i=Math.floor(f),a=f-i;
 return [[221+i,1-a],[222+i,a]];
}

