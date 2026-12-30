import {edges} from './assets/ir40/edge33.js';

const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
export function ease(x){x=clamp(x);return x*x*(3-2*x)}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const follow=(a,b,dt,t)=>a+(b-a)*-Math.expm1(-dt/t);
const tau=2*Math.PI;
export function restart33(p){
 if(p.motion34)p.edge34=null;
 p.edge33=p.brake33=p.back33=p.cross33=p.drive33=p.carry33=p.shift33=p.peek33=p.bump33=p.goalStep33=p.set33=p.stance33=p.single33=0;
 p.irCadence=p.irReach=p.irGlide=p.irPaceLag=0;
 p.stopSide33=0;p.lastDir33=p.heading;p.load33=p.reception33=null;p.kneeFall33=false;p.irTime=0;
 p.catchYaw57=p.catchReach57=0;
}
export function step33(p,dt,profile,speed,state){
 const h=p.heading||0,cs=Math.cos(h),sn=Math.sin(h);
 const across=p.vx*sn-p.vz*cs,forward=p.vx*cs+p.vz*sn;
 const chase=(key,to,time)=>p[key]=follow(p[key]||0,to,dt,time);
 p.clock33=(p.clock33??(p.number||1)*.321)+dt;
 p.frost33=Math.min(1,(p.frost33||0)+dt*(.0028*speed+.08*(p.brake33||0)));
 const path=Math.atan2(p.vz,p.vx);
 const curvature=speed>1?-wrap(path-(p.lastDir33??path))/Math.max(.001,dt):0;
 p.lastDir33=speed>1?path:h;
 const loaded=ease((speed-.65)/3.4),fatigue=1-(p.stamina??1);
 const side=clamp(across/4,-1,1);
 chase('edge33',clamp(curvature*speed/12+side*.36,-1,1)*loaded,.14);
 if((p.brake33||0)<.075)p.stopSide33=Math.sign(p.edge33||side||1);
 chase('brake33',Math.max(p.skateBrake||0,clamp(((p.irPaceLag??speed)-speed)*.84))*ease(speed/2),.078);
 chase('back33',ease((-forward-.15)/1.8),.16);
 chase('cross33',side*loaded*(1-p.brake33),.14);
 chase('drive33',clamp((speed-(p.irPaceLag??speed))*1.1)*loaded,.105);
 p.bump33=(p.bump33||0)*Math.exp(-dt*7);
 if(p.goalie){
  chase('goalStep33',clamp(across/2.5,-1,1),.093);
  const target=p.lookTarget;
  const distance=target?Math.hypot(target.x-p.x,target.z-p.z):30;
  chase('set33',Math.max(p.drawSet||0,p.goalieReady||0,ease((17-distance)/14)),.11);
  return;
 }
 const owner=state?.puck?.owner===p.id&&!!p.id;
 chase('stance33',p.faceoffReady?1:0,.14);
 const active=p.action==='skate'||p.action==='idle';
 const carrier=owner&&active;
 const burst=carrier&&speed>6.9&&!p.soloRun&&!p.skillShieldThreatId&&Math.abs(p.stickShift||0)<.18;
 chase('single33',burst?ease((speed-6.9)/1.2):0,burst?.2:.065);
 const receiving=p.receiveTimer>0?Math.sin(Math.PI*clamp(p.receiveTimer/.34)):0;
 chase('carry33',carrier?1:0,carrier?.16:.085);
 const cadence=profile.freq*(.45+.24*profile.deke+.18*loaded);
 p.handle33=((p.handle33??.25)+dt*cadence*(1-.18*fatigue))%1;
 const stick=Math.sin(tau*p.handle33+.23*Math.sin(p.clock33*3));
 const shield=p.skillShieldThreatId ? .11 : 0;
 const sway=stick*(.085+.135*profile.deke)+.085*receiving+shield;
 const protecting=Math.abs(p.stickShift||0)>.22||p.soloRun;
 chase('shift33',carrier&&!protecting?sway*p.carry33:0,.072);
 // Eyes lead the shoulders. Use the same on-ice read in live play and replay.
 let angle=wrap((p.gazeYaw??h)-h);
 if(!owner&&state?.puck){
  const q=state.puck;
  angle=wrap(Math.atan2(q.z-p.z,q.x-p.x)-h);
  if(Math.abs(angle)>2.7)angle=0;
 }else if(carrier&&Math.abs(angle)<.08){
  angle=.34*Math.sin(2.4*p.clock33)*ease(Math.sin(p.clock33*1.65));
 }
 chase('peek33',clamp(-angle,-.72,.72),.125);
}
export function contact33(p,release,samples,turn){
 const path=edges[p.ir40];
 let x=0,z=0;
 for(const [i,w] of samples){
  const k=i<136?i:136+Math.floor((i-136)/17);
  x+=w*path[k*2]*.0001;z+=w*path[k*2+1]*.0001;
 }
 const c=Math.cos(turn),s=Math.sin(turn);
 const result=[x*c+z*s,z*c-x*s];
 // Keep the puck down during the backswing. Move it from the possession
 // point into the actual strike pocket, independently of the airborne toe.
 const load=p.load33;
 if(!release&&load&&p.action===load.action&&!p.actionReleased){
  const u=ease((p.actionDuration-p.actionTimer)/Math.max(.001,p.actionContact));
  const end=load.end;
  const a=(p.heading||0)-load.heading;
  const bx=load.x*Math.cos(a)+load.z*Math.sin(a),bz=load.z*Math.cos(a)-load.x*Math.sin(a);
  if(p.motion47&&p.action==='shoot'&&p.shotVariant==='backhand'){
   // A straight chord between opposite sides brings the puck under the
   // player's chest and forces the knob up into the visor. Sweep out in
   // front instead. The blade and the owned puck share this exact path.
   // Preserve the start and strike positions, trim the peak travel rate.
   const bow=clamp(1.15-(bz+end[1])*.5,0,.35);
   if(bow>0){
    const t=clamp((p.actionDuration-p.actionTimer)/Math.max(.001,p.actionContact));
    const v=u+(t-u)*.55;
    return [bx+(end[0]-bx)*v,bz+(end[1]-bz)*v+4*v*(1-v)*bow];
   }
  }
  return [bx+(end[0]-bx)*u,bz+(end[1]-bz)*u];
 }
 return result;
}
