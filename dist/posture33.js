// Corrections to the existing bind-space transforms. No renderer clock:
// slow motion and repeated draws of a simulation snapshot give the same pose.
import * as T from './vendor/three.module.js';
import {ease} from './stride33.js';
import {HOLD_SECONDS} from './goalie-hold.js';
import {meet70} from './meet70.js';
import {arms69} from './arms69.js';
import {legs69} from './legs69.js';
import {held69,fitPocket69} from './held69.js';
const V=T.Vector3,M=T.Matrix4,tau=2*Math.PI;
const v=new V(),pivot=new V(),rot=new M(),euler=new T.Euler();
const abs=Math.abs;
function tilt(m,p,x,y,z){
 rot.makeRotationFromEuler(euler.set(x,y,z,'YXZ'));
 const e=rot.elements;
 e[12]=p.x-e[0]*p.x-e[4]*p.y-e[8]*p.z;
 e[13]=p.y-e[1]*p.x-e[5]*p.y-e[9]*p.z;
 e[14]=p.z-e[2]*p.x-e[6]*p.y-e[10]*p.z;
 m.premultiply(rot);
}
function move(m,x,y,z){
 const e=m.elements;e[12]+=x;e[13]+=y;e[14]+=z;
}
function fit(a,goal){
 const g=a.mesh.geometry.attributes;
 const parts=Array.from({length:19},()=>[]);
 for(let i=0;i<g.position.count;i++){
  const j=g.skinIndex.getX(i),y=g.position.getY(i);
  if(goal ? (j===8&&y<.25)||j===9||(j>=13&&j<=16) : ((j===15||j===16)&&y<.036)||(j===18&&y<.02)){
   parts[j].push(g.position.getX(i),y,g.position.getZ(i));
  }
 }
 return parts.map(list=>new Float32Array(list));
}
function floor(m,pts){
 let result=Infinity;const e=m.elements;
 for(let i=0;i<pts.length;i+=3)result=Math.min(result,e[1]*pts[i]+e[5]*pts[i+1]+e[9]*pts[i+2]+e[13]);
 return result;
}
// The stored drop has a baked head yaw as well as a torso pitch. Correct
// the residual after posing, at the pinned neck. Preserve roll, the head
// shape and subsequent impact impulses. No camera or previous-frame cache.
const aim76=new V(),q76=new T.Quaternion(),arc76=new T.Quaternion();
function squareMask76(m,k){
 const cp=Math.cos(k.pitch);
 aim76.set(Math.sin(k.yaw)*cp,-Math.sin(k.pitch),Math.cos(k.yaw)*cp);
 v.set(0,0,1).transformDirection(m);
 q76.setFromUnitVectors(v,aim76);
 const angle=2*Math.acos(Math.min(1,q76.w));
 if(angle<1e-6)return;
 arc76.identity().slerp(q76,k.maskAim76*Math.min(.86,.31/angle));
 pivot.set(0,1.50,.176).applyMatrix4(m);
 v.copy(pivot).applyQuaternion(arc76);
 rot.makeRotationFromQuaternion(arc76).setPosition(pivot.sub(v));
 m.premultiply(rot);
}
// Local +X is the catch side for a left-catching keeper. Apply all
// corrections to both the leather and the net, then ground the rigid
// blocker/stick assembly once, including after the outlet sweep.
function keeper68(a,p,b,t,scale,pts,k){
 const side=a.profile.hand==='L'?1:-1;
 const across=p.goalStep33||0,low=ease((k.bend-.16)/.59);
 const set=p.set33||0,post=k.post;
 const centre=side*.116*ease(k.bend/.77);
 const shift=centre+across*.042+k.lean;
 const sit=.073*set*(1-low),breath=.005*Math.sin(t*2.7)*(1-low);
 const base=(.0015-a.mesh.position.y)/scale;
 pivot.set(0,.92,0).applyMatrix4(b[1].matrix);
 for(const j of [1,2,3,4,5,6,7,9,17]){
  const w=j===1?.44:1;
  tilt(b[j].matrix,pivot,w*(j===3?.062:.11)*set*(1-low),-.084*post*w,
   -w*(.063*across+.12*post+.24*k.lean));
  move(b[j].matrix,w*shift,breath*w-sit*(j===5?.4:1),-.29*sit);
 }
 const slide=Math.sin(tau*(p.irStep||0))*across*(1-low);
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side,near=Math.max(0,sign*post);
  const close=-sign*(.056*set*(1-low)+.094*low);
  const reach=sign*Math.max(0,sign*k.reach)*low*.15;
  const dx=centre+close+reach+.045*sign*near;
  const thigh=b[11+i].matrix,shin=b[13+i].matrix,boot=b[15+i].matrix;
  move(thigh,.53*shift+.43*dx-.35*centre,-.58*sit,.28*sit-.036*near);
  // Tuck the near pad back along the goal line. The far knee stays
  // higher and its skate can push back toward the slot.
  pivot.set(.210*sign,.601,.157).applyMatrix4(shin);
  for(const m of [shin,boot]){
   tilt(m,pivot,0,sign*(.31*near-.08*k.up),0);
   move(m,dx+.024*slide,0,-.139*near);
  }
  const padY=floor(shin,pts[13+i]),runnerY=floor(boot,pts[15+i]);
  const drop=base-Math.min(padY,runnerY)+.016*Math.max(0,slide*sign);
  move(shin,0,drop,0);move(boot,.025*slide,drop,0);
 }
 const pocket=v.set(.409*side,1.065,.433).applyMatrix4(b[9].matrix);
 const limit=(v,d)=>Math.min(d,Math.max(-d,v));
 const dx=limit((.39*side-pocket.x)*k.glove+k.catchX,.31)-.065*post;
 const dy=limit((.95-pocket.y)*k.glove+k.catchY,.33)-.082*Math.max(0,post*side)-.11*k.feed;
 const dz=limit((.425-pocket.z)*k.glove+k.catchZ,.205)-.077*Math.max(0,post*side);
 for(const j of [6,7,9,17]){
  const w=j===6?.26:j===7?.74:1;
  move(b[j].matrix,w*dx,w*dy,w*dz);
 }
 const m=b[8].matrix;
 pivot.set(-.415*side,1.04,.42).applyMatrix4(m);
 const bx=limit((-.48*side-pivot.x)*k.block+k.palmX,.235);
 const by=limit((.96-pivot.y)*k.block+k.palmY,.29);
 const bz=limit((.44-pivot.z)*k.block+k.palmZ,.159);
 const sweep=k.sweep,feed=k.feed;
 // Rotate down from the elbow for low shots, opening the paddle. Both
 // blocker and blade come from the same weighted bone in the kit.
 tilt(m,pivot,1.92*Math.min(0,by)+.135*feed-.105*sweep,
  side*(.236*sweep-.10*feed),0);
 const stick=v.set(0,.02,.69).applyMatrix4(m);
 const tx=shift*.71*(1-k.block)+bx+side*.046*sweep;
 const tz=bz+.058*sweep-.064*Math.max(0,-post*side);
 const ax=tx+(limit(-stick.x,.24)-tx)*feed;
 // Stick geometry behind the contact face differs by blade pattern.
 const blade=a.profile.stick_profile.model;
 const contact=blade==='RELAY'?.655:blade==='ARC'?.651:blade==='WALL'?.6485:.647;
 const az=tz+(limit((contact+(k.push??0))/a.mesh.scale.z-stick.z,.24)-tz)*feed;
 const ground=(.001-a.mesh.position.y)/scale-floor(m,pts[8]);
 const ay=ground+Math.max(0,by-ground)*k.block*(1-feed);
 move(m,ax,ay,az);
 for(const j of [4,5]){
  const w=j===4?.25:.74;
  move(b[j].matrix,w*(ax-shift),w*ay,w*az);
 }
 if(Number.isFinite(k.hinge))emergency69(a,b,pts,k,side,base);
 fitPocket69(a,p,HOLD_SECONDS);
 if(Number.isFinite(k.hinge)){
  legs69(b,side,pts,k,base);
  // Lay the blade flat across the five-hole with the blocker wrist as pivot.
  // Leave the blade free on a deflection, a poke, a post play or an outlet.
  const seal=k.hinge*(1-Math.min(1,Math.max(k.block,k.deflect,k.sweep,k.feed,
    Math.abs(k.post),Math.abs(k.stack),k.sprawl,k.roll,k.paddle,k.close)));
  if(seal>0){
   const e=m.elements;
   pivot.set(-.438*side,1.021,.409).applyMatrix4(m);
   tilt(m,pivot,0,0,seal*limit(-Math.atan2(e[1],e[0]),.34));
   const x=v.set(.03*side,.02,.69).applyMatrix4(m).x;
   const lowY=floor(m,pts[8]);
   const lift=base-.0005-lowY;
   move(m,limit(-x,.106)*seal,Math.max(lift,lift*seal),0);
  }
  meet70(a,b,k,side,pts);
  if(k.maskAim76>0&&p.lookTarget)squareMask76(b[3].matrix,k);
  // Absorb a puck about the spine and neck sockets before solving the
  // elbows. Move glove and web as one, blocker and stick as one.
  if(k.chest72||k.yaw72){
   pivot.set(0,.905,-.018).applyMatrix4(b[2].matrix);
   for(const j of [2,3])tilt(b[j].matrix,pivot,-k.chest72,k.yaw72,0);
  }
  if(k.head72){
   pivot.set(0,1.50,.176).applyMatrix4(b[3].matrix);
   tilt(b[3].matrix,pivot,-k.head72,0,0);
  }
  if(k.glove72)for(const j of [9,17])move(b[j].matrix,0,0,-k.glove72);
  if(k.block72)move(b[8].matrix,0,0,-k.block72);
  arms69(a,b,side);
 }
}
// The hip is the common pivot for the sweater, shoulder sockets and mask.
// Downstream bends use the *posed* socket, never a world-space offset.
// The two glove bones share every transform, as do each pad and runner.
function emergency69(a,b,pts,k,side,base){
 const edge=k.edge,shade=k.shade,turn=k.swivel;
 const stack=k.stack,roll=k.roll,down=k.sprawl,stop=k.paddle;
 const heap=abs(stack),fan=k.fan,fly=k.fly,launch=k.kick;
 const relaxed=1-Math.max(k.close,k.feed);
 const weight=Math.max(abs(edge),abs(shade),abs(turn),heap,roll,down,stop,fan,abs(launch),abs(fly));
 if(weight<.00001||relaxed<.00001)return;
 const bank=(.125*shade+.075*edge+.23*fly+.085*launch-1.11*stack+.06*turn)*relaxed;
 const pitch=(.065*abs(edge)+.095*stop+1.14*down-1.74*roll+.12*heap)*relaxed;
 const yaw=(.39*turn+.13*stack+.08*launch-.15*fly)*relaxed;
 const sink=(.116*heap+.26*roll+.108*down+.049*abs(launch)+.021*abs(edge))*relaxed;
 const dx=(.031*edge+.033*shade+.032*fly+.043*launch-.065*stack)*relaxed;
 pivot.set(0,.91,.018).applyMatrix4(b[1].matrix);
 for(const j of [1,2,3,4,5,6,7,8,9,17]){
  const w=j===1?.49:1;
  tilt(b[j].matrix,pivot,w*pitch,w*yaw,-w*bank);
  move(b[j].matrix,w*dx,-w*sink,.04*down*w);
 }
 // Keep the eyes up as the chest dives. Do not swivel the mask
 // relative to the world while the body rolls underneath it.
 pivot.set(0,1.50,.176).applyMatrix4(b[3].matrix);
 tilt(b[3].matrix,pivot,-.53*pitch,-.25*yaw,.35*bank);
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side;
  const lead=Math.max(0,sign*launch),outside=Math.max(0,sign*stack);
  const trail=Math.max(0,-sign*launch);
  const load=Math.max(0,-sign*edge),swing=Math.max(0,sign*edge);
  const wide=sign*(.09*lead-.042*trail+.044*fan+.073*load-.026*swing);
  const x=(wide+.038*stack+.03*sign*outside)*relaxed;
  const lift=(.093*outside+.022*swing)*relaxed;
  const z=(.10*lead-.093*trail+.057*load-.07*swing+.117*roll+.033*outside)*relaxed;
  const thigh=b[11+i].matrix,shin=b[13+i].matrix,boot=b[15+i].matrix;
  pivot.set(.210*sign,.601,.157).applyMatrix4(shin);
  const tx=relaxed*(-.52*roll+.39*down+.05*trail);
  const ty=sign*relaxed*(.16*lead+.28*trail+.14*load-.11*swing-.26*outside-.24*roll);
  const tz=sign*relaxed*(.53*outside+.54*roll+.22*down);
  for(const m of [shin,boot])tilt(m,pivot,tx,ty,tz);
  const height=Math.min(floor(shin,pts[13+i]),floor(boot,pts[15+i]));
  for(const m of [shin,boot])move(m,x,base-height+lift,z);
  move(thigh,.53*x+.34*dx,.44*lift-.32*sink,.52*z);
 }
 // Open from the shoulder. The lead elbow extends while the free
 // arm counters the roll. No scaling of the arm or stick.
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side,arm=i?6:4,hand=8+i;
  const far=Math.max(0,sign*fly),guard=Math.max(0,-sign*fly);
  const high=Math.max(0,sign*stack),brace=Math.max(0,-sign*stack);
  const contact=i?k.glove:k.block;
  const spread=relaxed*(.54*fan+.11*guard+.42*high+.25*roll+.11*far)*(1-contact*.84);
  const lunge=relaxed*(.16*far+.11*high+.073*fan)*(1-contact*.7);
  const depth=relaxed*(.24*down+.12*stop+.08*brace+.11*roll);
  pivot.set(.226*sign,1.423,.128).applyMatrix4(b[2].matrix);
  for(const j of i?[6,7,9,17]:[4,5,8]){
   const w=j===arm?.61:1;
   tilt(b[j].matrix,pivot,-depth*w,.12*sign*turn*w,sign*spread*w);
   const ratio=j===arm?.16:j===arm+1?.69:1;
   move(b[j].matrix,sign*lunge*ratio,ratio*relaxed*(.108*high-.073*stop-.073*down),ratio*.075*down);
  }
  if(!i){
   // The blade and blocker are one rigid mesh. Open its face about
   // the wrist before correcting the bottom edge against the ice.
   const m=b[8].matrix;
   pivot.set(-.438*side,1.021,.409).applyMatrix4(m);
   tilt(m,pivot,-.58*stop-1.04*down+.65*roll-.38*heap,-.28*turn,
    side*(.245*stop+.47*down)+.73*bank);
  }
  const floorY=floor(b[hand].matrix,pts[hand]);
  // A peek or a lateral shuffle may not lift the blade off the ice.
  // Leave the blocker free on an actual deflection or recovery.
  const clearance=base-.0005-floorY;
  const free=Math.min(1,2*(k.block+abs(fly)+fan+heap+roll+down));
  const raise=clearance>0?clearance:i?0:clearance*(1-free);
  if(raise){
   move(b[arm].matrix,0,raise*.18,0);move(b[arm+1].matrix,0,raise*.7,0);
   move(b[hand].matrix,0,raise,0);
   if(i)move(b[17].matrix,0,raise,0);
  }
 }
}
function goalie(a,p,b,t,scale,pts){
 if(p.keeper68)return keeper68(a,p,b,t,scale,pts,p.keeper68);
 const across=p.goalStep33||0,low=p.goalieSaveDrop||0,set=p.set33||0;
 const sway=.042*across+.025*(p.goalieLateralReach||0)*(p.goaliePostLocalSide||Math.sign(across));
 const breath=.005*Math.sin(t*2.7)*(1-low);
 const sit=.087*set*(1-low);
 const root=b[1].matrix;
 pivot.set(0,.92,0).applyMatrix4(root);
 for(const j of [1,2,3,4,5,6,7,9,17]){
  const w=j===1?.4:1;
  tilt(b[j].matrix,pivot,w*(j===3?.066:.118)*set*(1-low),0,-w*.075*across);
  move(b[j].matrix,sway*w,breath*w-sit*(j===5?.38:1),-.29*sit);
 }
 const slide=Math.sin(tau*(p.irStep||0))*across*(1-low);
 for(let i=0;i<2;i++){
  const s=(i?1:-1)*(a.profile.hand==='L'?1:-1),kick=Math.max(0,slide*s);
  const close=-s*.065*set*(1-low),extension=Math.max(0,s*(p.goalieLateralReach||0))*low*s*.13;
  move(b[11+i].matrix,.45*sway,-.58*sit,.28*sit);
  const shin=b[13+i].matrix,boot=b[15+i].matrix;
  // Pad takes the load as the runner rolls off the ice in a butterfly.
  const padY=floor(shin,pts[13+i]),runnerY=floor(boot,pts[15+i]);
  const base=(.0015-a.mesh.position.y)/scale;
  const drop=base-Math.min(padY,runnerY)+.018*kick;
  move(shin,.024*slide+.58*(close+extension),Math.max(base-padY,drop-(padY-Math.min(padY,runnerY))*low),0);
  move(boot,.05*slide+close+extension,drop,0);
 }
 // Meet a high shot with the catcher, then bring it in to the chest.
 const catchKind=p.saveCaught?p.coverKind:p.saveType;
 if((p.action==='save'||p.saveCaught)&&catchKind==='glove'&&p.saveTarget){
  const reach=ease(((p.actionDuration||0)-(p.actionTimer||0))/.19);
  const close=p.saveCaught?ease((3-p.freezeRemaining)/.46):0;
  const weight=p.saveCaught?1:reach*ease(p.actionTimer/.18);
  const side=a.profile.hand==='L'?1:-1;
  const pocket=v.set(.409*side,1.065,.421).applyMatrix4(b[9].matrix);
  const target=p.saveTarget,h=p.heading||0;
  const across=((target.x-p.x)*Math.sin(h)-(target.z-p.z)*Math.cos(h))/a.mesh.scale.x;
  const y=(target.y-a.mesh.position.y)/scale;
  const limit=x=>Math.max(-.235,Math.min(.235,x))*weight;
  const dx=limit((1-close)*across+close*.205*side-pocket.x);
  const dy=limit((1-close)*y+close*(.9-.24*low)-pocket.y);
  for(const [j,w] of [[6,.29],[7,.73],[9,1],[17,1]])move(b[j].matrix,w*dx,w*dy,w*(.042-.126*close)*weight);
 }
 // The blocker & its stick share the same transform in these meshes.
 const m=b[8].matrix;
 move(m,sway*.7,0,0);
 const correction=(.001-a.mesh.position.y)/scale-floor(m,pts[8]);
 if(Number.isFinite(correction)){
  const dz=Math.max(correction,p.action==='save'?0:Math.max(-.045,correction));
  move(m,0,dz,0);move(b[5].matrix,.35*sway,dz*.65,0);
 }
}
export function posture33(a,p){
 const b=a.bones,scale=a.mesh.scale.y,t=p.clock33||0,pr=a.profile.trace;
 const pts=a.floor33??=fit(a,p.goalie);
 if(p.goalie){goalie(a,p,b,t,scale,pts);return}
 const hand=a.profile.hand==='L'?1:-1;
 const step=tau*(p.irStep||0),push=p.irReach||0,glide=p.irGlide||0;
 const brake=p.brake33||0,back=p.back33||0,cross=p.cross33||0,edge=p.edge33||0;
 const effort=p.drive33||0,fatigue=1-(p.stamina??1);
 const ready=(p.stance33||0)*(.8+.2*(p.drawLoad||0))*(p.drawRole==='D'?.73:1);
 const release=p.actionContact||.1,elapsed=(p.actionDuration||0)-(p.actionTimer||0);
 const firing=['shoot','pass','slapshot','windup'].includes(p.action);
 const load=firing?ease(elapsed/release)*(1-ease((elapsed-release)/.24)):0;
 const free=1-load,flow=free*(1-ready);
 const phase=Math.cos(step-.44),pulse=Math.sin(t*(2.45+fatigue)+pr.arc);
 const lean=(.12+pr.lean*.008)*edge*flow;
 // In the authored clip boot 16 recovers in the first half, boot 15
 // in the second. Shift the mass over the opposite (loaded) runner.
 const transfer=.102*Math.cos(step)+(.096+.13*pr.stride)*Math.sin(step);
 const sway=-hand*transfer*push*flow*(1-.46*back);
 const hip=sway+.056*edge*flow+(p.bump33||0)*.023;
 const sink=(.015+pr.low*.18)*glide+.044*brake+.034*effort+.074*ready;
 const down=-sink*free+.006*pulse*(1+fatigue)+.012*push*flow*Math.cos(2*step);
 const pitch=free*(.066*glide+.105*effort+.105*brake+.145*ready+.02*fatigue);
 const counter=-hand*.105*push*Math.sin(step-.26)*flow;
 const twist=counter+.25*(p.peek33||0)*free+.045*ready*Math.sin(t*3);
 // Rotate about the waist, then compensate at the neck to keep the horizon.
 pivot.set(.01,.99,.028).applyMatrix4(b[1].matrix);
 for(const j of [1,2,3,4,5,6,7]){
  const factor=j===1?.22:j===5||j===7?.31:j===4||j===6?.79:1;
  const w=j===1?-.46:factor;
  tilt(b[j].matrix,pivot,pitch*factor,twist*w,-factor*(lean+.03*phase*push));
  move(b[j].matrix,hip*(j===1?1:factor),down*(j===1?1:factor),-sink*.37*factor);
 }
 pivot.set(.04*hand,1.485,.26).applyMatrix4(b[3].matrix);
 tilt(b[3].matrix,pivot,-.76*pitch+.016*pulse,(p.peek33||0)*.8-twist*.55,.53*lean);
 // Independently roll each runner around its contact edge. The recovery
 // skate can rise but cannot displace the planted skate through the ice.
 const boots=b[15].matrix,shoe=b[16].matrix;
 const y0=floor(boots,pts[15]),y1=floor(shoe,pts[16]),support=Math.min(y0,y1);
 const target=(.0015-a.mesh.position.y)/scale;
 for(let k=0;k<2;k++){
  const side=(k?1:-1)*hand,phaseK=step+Math.PI*k;
  const foot=b[15+k].matrix,shin=b[13+k].matrix,thigh=b[11+k].matrix;
  const wave=Math.sin(phaseK),arc=(1-Math.cos(phaseK))*.5;
  const stretch=push*(1-back)*(1-brake)*Math.max(0,-Math.cos(phaseK+.32))**2;
  const returnLeg=Math.max(0,-wave)**2;
  const inside=Math.max(0,side*(cross+.38*edge));
  const over=Math.max(0,-side*cross)*returnLeg*push;
  const shift=flow*(side*back*(.105*arc-.03)+cross*(.065*wave-.03)+side*brake*.072
    +side*(.067*stretch-.12*returnLeg*push-.13*over-.036*inside))+side*ready*.085;
  const fore=flow*(back*.124*wave-side*.12*cross+side*.052*brake-.107*stretch+.11*over)+side*.065*ready;
  const knee=.058*back+.044*brake+.052*ready+.028*effort;
  move(thigh,.66*hip+.28*shift,down*.65,knee*.4+fore*.25);
  move(shin,.31*hip+.67*shift,down*.25,knee*.7+fore*.58);
  pivot.set(side*.23,.016,.072).applyMatrix4(foot);
  const yaw=flow*(side*back*.40*wave+.33*cross+(p.stopSide33||1)*.92*brake)+side*.13*ready;
  tilt(foot,pivot,0,yaw,-lean*.76-side*brake*.099);
  tilt(shin,pivot,0,yaw*.36,-lean*.28);
  const lift=Math.max(0,(k?y1:y0)-support);
  const rise=lift*(.72-.64*back)*(1-brake)*(1-ready)+.033*over*flow;
  move(shin,0,(rise-lift)*.55,0);
  move(foot,shift,target+rise-floor(foot,pts[15+k]),fore);
 }
 const stick=b[18].matrix;
 const floorChange=target-floor(stick,pts[18]);
 const window=firing?ease(1-Math.max(0,abs(elapsed-release)-1/90)/.026):1;
 const dy=Math.max(floorChange,Math.max(-.11,floorChange)*window);
 // Move both gloves, shaft and blade together, including during drop/catch.
 if(Number.isFinite(dy))for(const j of [8,9,10,18,5,7])move(b[j].matrix,0,dy*(j===5||j===7?.64:1),0);
 // Glove geometry is authored around the stick in bind space. Reuse its
 // transform, including the rotation during a wind-up. The lower palm may
 // slide a little along the shaft, never away from it on a free stride.
 const slip=Math.min(.016,(.018*push*Math.sin(step+.38)+.035*brake+.012*ready*pulse)*free);
 const shaft=b[10].matrix;
 b[8].matrix.copy(shaft);
 b[9].matrix.copy(shaft);
 v.set(.68968693*hand,-.71767463,.09630714).transformDirection(shaft).multiplyScalar(slip);
 move(b[9].matrix,v.x,v.y,v.z);
 move(b[7].matrix,v.x*.6,v.y*.6,v.z*.6);
}

// A captured puck belongs in the pocket while the physics owner is the
// goalie. Return to the game trajectory before an outlet pass is released.
export function puckView33(puck,players,actors){
 if(!puck?.owner)return puck;
 const g=players.find(p=>p.id===puck.owner);
 if(!g?.goalie||!g.motion33||!g.saveCaught||g.coverKind!=='glove')return puck;
 const a=actors?.get(g.ir40);
 if(!a?.mesh.visible)return puck;
 return held69(puck,g,a);
}
