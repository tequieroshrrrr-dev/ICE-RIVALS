// Levels are editable gameplay tuning, not measured athlete ratings.
import {getGrip} from './handedness.js';
export const SKILL_DEFINITIONS=Object.freeze({
 hidden_pass:{label:'Скрытая передача',duration:2,cooldown:25,implemented:true,parameter:'passContact',maximum:.10,accuracyMaximum:.4,description:'Переход от замаха к пасу после реальной попытки соперника закрыть бросок.'},
 soft_hands:{label:'Лёгкие руки',duration:3,cooldown:25,implemented:true,parameter:'stickShift',maximum:.12,description:'Смена направления при реальной попытке отбора соперником.'},
 touch_pass:{label:'Пас в касание',duration:1,cooldown:20,implemented:true,parameter:'touchError',maximum:.4,description:'Заранее подготовленная передача при реальном контакте крюка с шайбой.'},
 explosive_start:{label:'Взрывной старт',duration:2,cooldown:25,implemented:true,parameter:'acceleration',maximum:.10,description:'Своевременный старт в свободное пространство после приёма шайбы.'},
 speed_control:{label:'Контроль на скорости',duration:3,cooldown:25,implemented:true,parameter:'turnDeceleration',maximum:.12,description:'Смена направления на скорости против сближающегося соперника.'},
 sharp_turn:{label:'Резкая смена курса',duration:1.5,cooldown:20,implemented:true,parameter:'acceleration',maximum:.08,description:'После торможения новая команда движения меняет направление.'},
 one_timer:{label:'В одно касание',duration:1,cooldown:25,implemented:true,parameter:'shotSpeed',maximum:.10,accuracyMaximum:.15,description:'Заранее подготовленный бросок при реальном контакте: выше скорость и точнее выбранное направление.'},
 prepared_slap:{label:'Подготовленный щелчок',duration:2,cooldown:30,implemented:true,parameter:'shotSpeed',maximum:.12,accuracyMaximum:.10,description:'Устойчивая стойка и точный тайминг: выше скорость и точнее выбранное направление.'},
 rebound_shot:{label:'Повторный бросок',duration:2,cooldown:25,implemented:true,parameter:'shotContact',maximum:.08,description:'Быстрый бросок после повторного получения собственной шайбы.'},
 steel_balance:{label:'Стальной баланс',duration:3,cooldown:30,implemented:true,parameter:'stun',maximum:.14,description:'Подготовленная торможением стойка перед реальным силовым контактом.'},
 body_shield:{label:'Защита корпусом',duration:3,cooldown:25,implemented:true,parameter:'stickShift',maximum:.10,description:'Корпус находится между шайбой и атакующим при повороте.'},
 backhand:{label:'Опасный бэкхенд',duration:2,cooldown:25,implemented:true,parameter:'shotContact',maximum:.08,speedMaximum:.06,accuracyMaximum:.15,description:'Быстрый и точный бросок после перекладки крюка на неудобную сторону.'},
 goalie_reflex:{label:'Реакция вратаря',duration:.45,cooldown:25,implemented:true,parameter:'goalieAcceleration',maximum:.12,description:'После распознанного опасного броска быстрее начинает перемещение; сейв не гарантирован.'},
});
export const SHOT_PERK_LIMITS=Object.freeze({speed:.12,accuracy:.20});
export const STARTING_SKILL_PROFILES=Object.freeze({
 'rus-kucherov':{hidden_pass:.85,soft_hands:.85,touch_pass:.8},
 'can-8478402':{explosive_start:.85,speed_control:.85,sharp_turn:.8},
 'rus-ovechkin':{one_timer:.85,prepared_slap:.85,rebound_shot:.75},
 'can-crosby':{steel_balance:.85,body_shield:.85,backhand:.85},
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function cleanSituationalSkills(value){
 const result={};if(!value||typeof value!=='object'||Array.isArray(value))return result;
 for(const id of Object.keys(SKILL_DEFINITIONS)){const n=value[id];if(typeof n==='number'&&Number.isFinite(n))result[id]=clamp(n,0,1);}
 return result;
}
export function resolveSituationalSkills(player,storage=null,suffix=''){
 let fromStorage;try{const raw=storage?.getItem('hockey-character-v1:'+player.id+suffix);const saved=raw&&JSON.parse(raw);if(saved&&Object.hasOwn(saved,'situationalSkills'))fromStorage=saved.situationalSkills;}catch{}
 return cleanSituationalSkills(fromStorage??player.situationalSkills??STARTING_SKILL_PROFILES[player.id]??(player.position==='G'?{goalie_reflex:.55}:{}));
}
export class SituationalSkillRuntime{
 constructor({diagnostics=false}={}){this.entries=new Map();this.diagnostics=diagnostics;this.log=[];}
 state(player){let state=this.entries.get(player.id);if(!state){state={active:{},cooldown:{}};this.entries.set(player.id,state);}return state;}
 activate(player,id,now){
  const def=SKILL_DEFINITIONS[id],level=player?.situationalSkills?.[id];
  if(!def?.implemented||!Number.isFinite(level)||level<=0||!Number.isFinite(now))return false;
  const state=this.state(player);if((state.cooldown[id]??-Infinity)>now||(state.active[id]?.until??-Infinity)>now)return false;
  state.active[id]={until:now+def.duration,level:clamp(level,0,1)};state.cooldown[id]=now+def.cooldown;
  if(this.diagnostics)this.log.push({playerId:player.id,id,at:now});return true;
 }
 strength(player,id,now){const a=this.entries.get(player.id)?.active[id];return a&&a.until>now?a.level:0;}
 consume(player,id,now){const strength=this.strength(player,id,now);if(strength)delete this.state(player).active[id];return strength;}
 end(player,id){const state=this.entries.get(player.id);if(state)delete state.active[id];}
 endControl(player){for(const id of ['explosive_start','sharp_turn','prepared_slap','rebound_shot','soft_hands','speed_control','body_shield'])this.end(player,id);if(player?.skillMotion)player.skillMotion.stickTarget=0;if(player){player.skillBackhandUntil=0;player.skillShieldThreatId=null;}}
 acceleration(player,now){return Math.max(...['explosive_start','sharp_turn'].map(id=>SKILL_DEFINITIONS[id].maximum*this.strength(player,id,now)));}
 stickRate(player,now){return 1+Math.max(...['soft_hands','body_shield'].map(id=>SKILL_DEFINITIONS[id].maximum*this.strength(player,id,now)));}
}

// Shared by human and CPU skating commands. A held button alone is not a new command.
export function observeSkillSkating(engine,p,mx,mz,sprint,dt){
 const now=engine.elapsed,m=Math.hypot(mx,mz),speed=Math.hypot(p.vx,p.vz),control=engine.state.puck.owner===p.id;
 const old=p.skillMotion||{sprint:false,dx:0,dz:0};const dx=m>.1?mx/m:0,dz=m>.1?mz/m:0;
 const commandChanged=m>.6&&Math.hypot(dx-old.dx,dz-old.dz)>.38;
 const lateral=m>.6?dx*Math.sin(p.heading)-dz*Math.cos(p.heading):0;
 const stick=engine.state.puck;
 if(control&&commandChanged&&Math.abs(lateral)>.3){
  const sign=Math.sign(lateral),deke=old.feintSign===-sign&&Number.isFinite(old.feintAt)&&now-old.feintAt<=.65;
  old.feintSign=sign;old.feintAt=now;
  if(deke){old.stickTarget=lateral<0?.84:-.25;old.dekeAt=now;}
  if(deke)for(const q of engine.state.players){
   if(q.team===p.team||q.goalie||q.stun>0||engine.isVaulting(q))continue;
   const rx=p.x-q.x,rz=p.z-q.z,d=Math.hypot(rx,rz),pd=Math.hypot(stick.x-q.x,stick.z-q.z);
   const facing=((stick.x-q.x)*Math.cos(q.heading)+(stick.z-q.z)*Math.sin(q.heading))/Math.max(.01,pd);
   const poke=q.action==='poke'&&q.actionTimer>0&&pd<1.95&&facing>.12;
   if(poke)engine.situationalSkills.activate(p,'soft_hands',now);
   if(speed>5&&d<2.2&&(q.vx*rx+q.vz*rz)/Math.max(d,.01)>1)engine.situationalSkills.activate(p,'speed_control',now);
   const protectedPuck=(stick.x-p.x)*(q.x-p.x)+(stick.z-p.z)*(q.z-p.z)<-.15;
   const localX=(-.72+old.stickTarget)*getGrip(p).sign,targetX=p.x+localX*Math.sin(p.heading)+.90*Math.cos(p.heading),targetZ=p.z-localX*Math.cos(p.heading)+.90*Math.sin(p.heading);
   const targetProtected=(targetX-p.x)*(q.x-p.x)+(targetZ-p.z)*(q.z-p.z)<-.15&&Math.hypot(targetX-q.x,targetZ-q.z)>pd;
   if(poke&&protectedPuck&&targetProtected&&engine.situationalSkills.activate(p,'body_shield',now))p.skillShieldThreatId=q.id;
  }
 }
 const brake=m>.6&&speed>2&&(dx*p.vx+dz*p.vz)/speed<-.55;
 if(control&&brake&&commandChanged){old.brakeAt=now;old.brakeX=dx;old.brakeZ=dz;p.skillBraceUntil=now+.4;}
 else if(control&&commandChanged&&Number.isFinite(old.brakeAt)&&now-old.brakeAt>=.08&&now-old.brakeAt<=.7&&Math.hypot(dx-old.brakeX,dz-old.brakeZ)>.38){
  engine.situationalSkills.activate(p,'sharp_turn',now);old.brakeAt=null;
 }
 if(control&&sprint&&!old.sprint&&m>.6&&Number.isFinite(p.skillReceivedAt)&&now-p.skillReceivedAt>=0&&now-p.skillReceivedAt<=.35&&speed<4.5){
  const blocked=engine.state.players.some(q=>q.team!==p.team&&!q.goalie&&!engine.isVaulting(q)&&q.stun<=0&&(()=>{const x=q.x-p.x,z=q.z-p.z,forward=x*dx+z*dz,side=Math.abs(x*dz-z*dx);return forward>0&&forward<3&&side<1;})());
  if(!blocked)engine.situationalSkills.activate(p,'explosive_start',now);
 }
 // The held blade moves gradually with lateral steering; the same offset is
 // consumed by the rendered stick and by its physical contact point.
 const target=control&&!['shoot','slapshot','pass','windup'].includes(p.action)?clamp(old.stickTarget||0,-.25,.84):0;
 const prior=Number.isFinite(p.stickShift)?p.stickShift:0,step=Math.max(0,dt)*.9*(control?engine.situationalSkills.stickRate(p,now):1);
 p.skillPreviousShift=prior;
 p.stickShift=prior+clamp(target-prior,-step,step);
 if(control&&prior<=.72&&p.stickShift>.72&&Number.isFinite(old.dekeAt)&&now-old.dekeAt<=2)p.skillBackhandUntil=now+.55;
 if(!control)old.stickTarget=0;
 old.sprint=!!sprint;old.dx=dx;old.dz=dz;p.skillMotion=old;
}
