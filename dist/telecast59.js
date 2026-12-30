import {broadcastArt74} from './portraits74.js';
import {airName59} from './tv-roster59.js';
import {director59,teamName,airClock59} from './tv-director59.js';
import {tvCredits73} from './tv-credits73.js';

const navy='#07182c',ink='#08172a',red='#e41139',white='#f7fbff',ice='#a1dfff';
const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
const maple=[0,-1,.13,-.7,.32,-.78,.25,-.2,.52,-.52,.58,-.37,.94,-.46,.84,-.12,1,-.06,.49,.39,.55,.57,.08,.51,.05,.92,-.05,.92,-.08,.51,-.55,.57,-.49,.39,-1,-.06,-.84,-.12,-.94,-.46,-.58,-.37,-.52,-.52,-.25,-.2,-.32,-.78,-.13,-.7];
const textEvents={save:['СЕЙВ','SAVE'],post:['ШТАНГА','POST'],'shot-block':['БЛОК БРОСКА','BLOCKED SHOT'],penalty:['УДАЛЕНИЕ','PENALTY'],offside:['ВНЕ ИГРЫ','OFFSIDE'],icing:['ПРОБРОС','ICING'],freeze:['ШАЙБА НАКРЫТА','PUCK COVERED']};

export function createTelecast59(){
 const screen=document.createElement('canvas'),ctx=screen.getContext('2d',{alpha:true});
 screen.id='telecast59';screen.hidden=true;screen.setAttribute('aria-hidden','true');
 document.body.appendChild(screen);
 const art=broadcastArt74();
 let loadedFor;
 function crest(team,x,y,h){
  const img=art.crest(team);
  if(!img){flag(team,x-h*.44,y-h*.27,h*.88);return;}
  const w=h*img.naturalWidth/img.naturalHeight;
  ctx.drawImage(img,x-w/2,y-h/2,w,h);
 }
 function photo(p,x,y,size){
  const image=art.photo(p);
  ctx.save();ctx.translate(x,y);
  const r=size*.5;
  ctx.beginPath();ctx.arc(r,r,r,0,Math.PI*2);ctx.clip();
  rect(0,0,size,size,fade(0,0,size,size,'#e5f5ff','#8cb2ca',true));
  if(image){
   const n=image.naturalWidth;
   ctx.drawImage(image,.105*n,.113*n,.79*n,.79*n,0,0,size,size);
  }else line(tr('НЕТ ФОТО','NO PHOTO'),r,r,.155*size,ink,'center',size*.87,900);
  ctx.lineWidth=Math.max(2,size*.045);ctx.strokeStyle='#ecfaff';ctx.stroke();ctx.restore();
 }
 const direct=director59(),credits=tvCredits73();
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let width=0,height=0,safe=0,top=0,en=false,previous='',lastMode='';
 const tr=(ru,us)=>en?us:ru;
 function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
 function box(x,y,w,h,color,slant=12){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x+slant,y);ctx.lineTo(x+w+slant,y);
  ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();
 }
 function line(text,x,y,size,col=white,align='left',max=width,weight=800,italic=false){
  ctx.font=(italic?'italic ':'')+weight+' '+size+'px "Arial",sans-serif';
  ctx.fillStyle=col;ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(text,x,y,max);
 }
 function fade(x,y,w,h,a,b,vert=false){
  const g=ctx.createLinearGradient(x,y,vert?x:x+w,vert?y+h:y);
  g.addColorStop(0,a);g.addColorStop(1,b);return g;
 }
 function flag(team,x,y,w){
  const h=w*.615;
  rect(x-1,y-1,w+2,h+2,'#ffffff77');rect(x,y,w,h,white);
  if(team==='RUS'){
   rect(x,y+h/3,w,h/3+.5,'#114db6');rect(x,y+2*h/3,w,h/3,red);
  }else{
   rect(x,y,w*.22,h,red);rect(x+w*.78,y,w*.22,h,red);
   ctx.beginPath();for(let i=0;i<maple.length;i+=2)ctx.lineTo(x+w*(.5+.24*maple[i]),y+h*(.5+.42*maple[i+1]));
   ctx.fillStyle=red;ctx.closePath();ctx.fill();
  }
 }
 function brand(x,y,sz){
  box(x,y,sz*.19,sz,red,sz*.35);box(x+sz*.34,y,sz*.19,sz,red,sz*.35);
  line('ICE RIVAL',x+sz*.9,y+sz*.54,sz*1.21,white,'left',sz*5.9,1000,true);
 }
 const surname=p=>airName59(p.name,en).trim().split(/\s+/).at(-1);
 // Keep the centre circle and both sticks unobstructed. Even if the skate
 // out was skipped, the two cards leave before the referee drops the puck.
 function startingLines(s,m){
  if(!credits.starters)return;
  const t=m.mode==='opening'?m.time-9.12:1;
  const until=m.mode==='faceoff'?s.phaseTimer-.68:1;
  if(t<=0||until<=0)return;
  const f=motion.matches?1:ease(Math.min(t,until)/.32);
  const k=Math.min(1.2,Math.max(1,1030/innerWidth));
  const w=356;
  credits.starters.forEach((players,i)=>{
   if(!players.length)return;
   const team=players[0].team,fg=i?ink:white;
   const x=i?width-safe-w*k:safe;
   ctx.save();ctx.globalAlpha=f;
   ctx.translate(x+(i?1:-1)*(1-f)*100,height*.48-(26+players.length*22)*k);ctx.scale(k,k);
   rect(0,0,w,52,i?white:red);flag(team,15,14,39);
   line(teamName(team,en),68,28,27,fg,'left',144,900,true);
   line(tr('СТАРТ','STARTERS'),w-14,28,19,fg,'right',105);
   let y=52;
   for(const p of players){
    const role=p.position==='G'?tr('В','G'):p.position==='D'?tr('З','D'):tr('Н','F');
    rect(0,y,w,44,p.position==='G'?'#14365af5':'#07182cf2');
    rect(0,y,w,1,'#bde3ff42');
    photo(p,6,y+2,40);
    line(role,63,y+23,18,ice,'center',30);
    line(p.number,100,y+23,25,white,'center',48,900,true);
    line(surname(p),134,y+23,23,white,'left',w-144,900);
    y+=44;
   }
   rect(0,y,w,4,ice);ctx.restore();
  });
 }
 function goalTitle(s,m){
  // Re-introduce the credits once the last replay angle cuts back to the
  // live bench run. Keep the score visible after the lower third clears.
  const goal=credits.goal;
  if(!goal||m.age>=5.2)return;
  const f=motion.matches?1:ease(Math.min(m.age+.045,5.2-m.age)/.26);
  const {team,scorer,assists,period,elapsed,powerPlay}=goal;
  const periodText=period>3?tr('ОТ ','OT ')+(period-3):period+tr('-Й ПЕРИОД',' PER');
  const k=Math.min(1.14,Math.max(1,1010/innerWidth));
  const bottom=height*.06;
  const w=784;
  ctx.save();ctx.globalAlpha=f;
  ctx.translate(safe-(1-f)*80,height-bottom-(scorer?170:48)*k);ctx.scale(k,k);
  box(91,0,213,48,team==='CAN'?white:red,13);
  flag(team,125,13,34);
  line(tr('ГОЛ','GOAL')+'  /  '+teamName(team,en),170,26,20,team==='CAN'?ink:white,'left',134,950,true);
  box(304,0,273,48,navy,13);
  line(periodText,330,26,21,ice,'left',137);
  line(airClock59(elapsed).padStart(5,'0'),564,26,28,white,'right',89);
  if(powerPlay){
   box(577,0,211,48,'#ffc85a',13);
   line(tr('В БОЛЬШИНСТВЕ','POWER PLAY'),689,26,20,navy,'center',191,900);
  }
  if(!scorer){ctx.restore();return;}
  box(0,48,w,78,fade(0,0,w,0,ink,'#0d2d4cf8'),23);
  box(0,48,126,78,team==='CAN'?red:navy,23);
  photo(scorer,7,15,108);
  line(scorer.number,166,90,41,ice,'center',76,1000,true);
  line(airName59(scorer.name,en),222,90,38,white,'left',w-234,900,true);
  for(let i=0;i<3;i++)box(w+8+i*10,48,5,78,i===0?white:red,23);
  rect(0,126,w,44,navy);
  const label=assists.length?tr(assists.length===1?'ПЕРЕДАЧА':'ПЕРЕДАЧИ',assists.length===1?'ASSIST':'ASSISTS'):tr('БЕЗ ПЕРЕДАЧ','UNASSISTED');
  line(label,19,149,21,ice,'left',150,800);
  assists.forEach((p,i)=>{
   const x=182+i*299;
   line(p.number,x+24,149,23,ice,'center',42,900,true);
   line(surname(p),x+54,149,22,white,'left',229,900);
   if(i)rect(x-7,137,1,22,'#bde3ff65');
  });
  rect(0,170,w,4,ice);ctx.restore();
 }
 function entrance(m){
  const t=m.time,v=motion.matches?1:ease(t/.6);
  const alpha=ease((2.32-t)/.46);
  if(t<2.32){
   ctx.save();ctx.globalAlpha=alpha;
   const k=Math.min(width/1180,height/650,1.14);
   // Rising diagonal ribbons reveal a window on the actual arena.
   // Start with an open window on the arena, and move the entire
   // title assembly together so no sliding plate can cover a letter.
   const sweep=motion.matches?1:.37+.63*ease(t/.79);
   box(-(width+250)*sweep-180,0,width+50,height,navy,200);
   box((width+50)*sweep-30,0,width+160,height,red,200);
   const y=height*.7;rect(0,0,width,height,fade(0,height*.32,width,height*.68,'#061a3100','#020d20ed',true));
   ctx.translate(width*.5,y);ctx.scale(k,k);
   ctx.translate(0,85*(1-v));
   box(-172,-124,318,57,navy,22);brand(-89,-108,26);
   box(-515,-51,510,102,fade(-500,0,470,0,'#89091f',red),34);
   box(-4,-51,493,102,fade(0,0,480,0,white,'#d4e5f2'),34);
   for(let i=0;i<3;i++){
    box(-532-10*i,-51,5,102,'#f72d51',34);
    box(501+10*i,-51,5,102,white,34);
   }
   crest('RUS',-426,0,85);crest('CAN',424,0,83);
   line(teamName('RUS',en),-201,4,62,white,'center',274,1000,true);
   line(teamName('CAN',en),207,4,62,navy,'center',263,1000,true);
   box(-58,-51,86,102,navy,34);
   line('VS',1,4,31,ice,'center',66,1000,true);
   line(tr('МЕЖДУНАРОДНЫЙ МАТЧ','INTERNATIONAL HOCKEY'),0,91,23,white,'center',550,800);
   rect(-312,89,99,2,'#dcf3ffc8');rect(213,89,99,2,'#dcf3ffc8');ctx.restore();
  }
  const shot=m.shot;
  if(!shot||!['home','away'].includes(shot.id))return;
  const p=current.players.find(o=>o.id===shot.playerId);
  if(!p||p.team!==shot.team||p.goalie)return;
  const f=ease(Math.min(t-shot.start,shot.end-t)/.35);
  lower(teamName(p.team,en),p,f);
 }
 function lower(title,p,f){
  const {team}=p,num=String(p.number),name=airName59(p.name,en);
  const k=Math.min(1.12,width/790,height/530);
  ctx.save();ctx.translate(safe-(motion.matches?0:110*(1-f)),height-Math.max(120*k,height*.18));ctx.scale(k,k);ctx.globalAlpha=f;
  box(103,-41,260,42,team==='CAN'?white:red,10);
  flag(team,137,-29,31);line(title,183,-18,21,team==='CAN'?ink:white,'left',186);
  box(0,0,694,84,fade(0,0,694,0,ink,'#0d2d4cf5'),22);
  box(0,0,131,84,team==='CAN'?red:navy,22);
  photo(p,7,-37,122);
  line(num,179,45,num.length>2?26:42,ice,'center',77,1000,true);
  line(name,232,45,38,white,'left',444,900,true);
  box(0,84,694,4,ice,1);
  for(let i=0;i<3;i++)box(703+i*10,0,5,84,i===0?white:red,22);
  ctx.restore();
 }
 function scoreboard(s,m,seconds){
  const scale=Math.min(Math.max(1,1080/innerWidth),1.45,width/1000,height/520);
  ctx.save();ctx.translate(safe,top);ctx.scale(scale,scale);
  const rows=[['RUS',red,white],['CAN',white,navy]];
  // All game state captions, including penalties, use the live clock.
  box(-3,-3,372,74,'#0000003b',0);
  rows.forEach(([team,bg,fg],i)=>{
   let y=i*34;rect(0,y,160,34,bg);flag(team,10,y+7,31);
   line(teamName(team,en),52,y+18,20,fg,'left',96,900,true);
   rect(160,y,54,34,i?'#162e4b':ink);
   line(s.score[team],187,y+18,26,white,'center',46,900);
  });
  rect(214,0,1,68,'#7193ab');rect(215,0,151,68,navy);
  const period=s.period>3?'OT '+(s.period-3):s.period+tr('-Й ПЕРИОД',' PER');
  line(period,290,14,14,ice,'center',132);
  line(airClock59(seconds).padStart(5,'0'),290,45,33,seconds<=60?'#ffb598':white,'center',135,900);
  const units=m.units;let y=68;
  const penalties=(s.penalties||[]).filter(p=>!p.waiting);
  if(s.delayedPenalty||units.RUS!==units.CAN||penalties.length){
   rect(0,y,366,28,'#ffc85a');
   const label=s.delayedPenalty?tr('ОТЛОЖЕННЫЙ ШТРАФ','DELAYED PENALTY'):
    units.RUS+' × '+units.CAN+'   '+penalties.map(p=>p.team+' '+airClock59(p.remaining)).join('   ');
   line(label,183,y+15,16,navy,'center',345);y+=28;
  }
  if(m.story){
   const {type,team,start,end,detail}=m.story;
   const f=motion.matches?1:ease(Math.min(m.elapsed-start+.03,end-m.elapsed)/.17);
   const tag=type==='post'&&detail==='bar'?tr('ПЕРЕКЛАДИНА','CROSSBAR'):textEvents[type][+en];
   ctx.globalAlpha=f;rect(0,y,366,32,navy);
   rect(0,y,5,32,team==='CAN'?white:red);line(tag,14,y+17,17,white,'left',221);
   if(team)line(teamName(team,en),353,y+17,15,ice,'right',112);
  }else if(m.mode==='faceoff'||m.mode==='goalieStop'||m.mode==='period'){
   rect(0,y,366,30,'#07182cf2');
   line(tr('БРОСКИ','SHOTS')+'     '+s.shots.RUS+'   —   '+s.shots.CAN,183,y+16,16,white,'center',335);
  }
  ctx.restore();
 }
 function result(s,m){
  const final=m.mode==='finished',k=Math.min(width/1180,height/640,1.1);
  const title=final?tr('ИТОГ МАТЧА','FINAL SCORE'):s.period>=3?tr('ВПЕРЕДИ ОВЕРТАЙМ','OVERTIME NEXT'):
    tr('ПОСЛЕ '+s.period+'-ГО ПЕРИОДА','END OF PERIOD '+s.period);
  ctx.save();ctx.translate(width*.5,height*.65);ctx.scale(k,k);
  const f=motion.matches||final?1:ease(m.age/.34);
  ctx.translate(0,(1-f)*70);ctx.globalAlpha=f;
  box(-255,-133,491,56,navy,17);line(title,0,-103,25,ice,'center',451,900,true);
  box(-526,-77,435,105,red,32);box(61,-77,435,105,white,32);
  crest('RUS',-441,-25,86);crest('CAN',441,-25,82);
  line(teamName('RUS',en),-245,-22,47,white,'center',249,950,true);
  line(teamName('CAN',en),251,-22,47,navy,'center',247,950,true);
  box(-112,-77,198,105,navy,32);
  line(s.score.RUS+' – '+s.score.CAN,3,-20,56,white,'center',166);
  box(-374,28,731,61,'#061526eb',17);
  line(s.shots.RUS+'   '+tr('БРОСКИ','SHOTS')+'   '+s.shots.CAN,-181,60,21,white,'center',287);
  line((s.hits?.RUS||0)+'   '+tr('СИЛОВЫЕ','HITS')+'   '+(s.hits?.CAN||0),181,60,21,white,'center',290);
  rect(-1,44,2,28,'#6885a3');ctx.restore();
 }
 function replay(m){
  const k=Math.min(1,width/730,height/530);
  ctx.save();ctx.translate(safe,top);ctx.scale(k,k);
  box(0,0,158,45,red,15);
  line(tr('ПОВТОР','REPLAY'),84,24,22,white,'center',130,1000,true);
  box(158,0,184,45,navy,15);
  line((m.angle+1)+' / '+m.total+'    ×'+String(m.rate),253,24,20,white,'center',162);
  rect(0,45,342,3,navy);rect(0,45,342*m.progress,3,ice);
  ctx.restore();
  if(m.cutAge<.36&&!motion.matches){
   const x=-width*.68+width*1.9*ease(m.cutAge/.36);
   for(const [a,b,color] of [[0,.025,white],[.028,.17,red],[.198,.215,navy],[.42,.015,ice]]){
    box(x+width*a,0,b*width,height,color,width*.23);
   }
  }
 }
 let current;
 function reset(){
  direct(null,0);credits.reset();screen.hidden=true;previous=lastMode='';current=null;
  delete document.body.dataset.air;delete document.body.dataset.spectator;
 }
 function draw(s,dt,view,seconds,blocked=false){
  const m=direct(s,dt,view,blocked);
  if(!m){if(!screen.hidden){screen.hidden=true;previous=lastMode='';delete document.body.dataset.air;delete document.body.dataset.spectator;}return;}
  if(loadedFor!==s){loadedFor=s;art.preload(s.players);}
  current=s;screen.hidden=false;
  if(lastMode!==m.mode){
   document.body.dataset.air=m.mode;
   document.body.dataset.spectator=s.cpuMatch?'yes':'no';lastMode=m.mode;
  }
  const w=innerWidth,h=innerHeight;
  // In regular play reuse the last scoreboard pixels between clock changes.
  const key=m.mode==='playing'&&!m.story?[w,h,Math.ceil(seconds),s.period,s.score.RUS,s.score.CAN,
    m.units.RUS,m.units.CAN,!!s.delayedPenalty,...(s.penalties||[]).map(p=>p.team+Math.ceil(p.remaining))].join('/'):'';
  if(key&&key===previous)return;
  previous=key;
  const d=Math.min(2,devicePixelRatio||1,2160/w);
  if(screen.width!==Math.round(w*d)||screen.height!==Math.round(h*d)){
   screen.width=Math.round(w*d);screen.height=Math.round(h*d);
  }
  const unit=Math.min(w/1500,h/850,1.6);
  width=w/unit;height=h/unit;
  ctx.setTransform(screen.width/width,0,0,screen.height/height,0,0);
  ctx.clearRect(0,0,width,height);
  safe=width*.032;top=height*.044;
  en=document.documentElement.lang==='en';
  if(m.mode==='opening'){entrance(m);startingLines(s,m);}
  else if(m.mode==='replay')replay(m);
  else if(m.mode==='goal'){
   scoreboard(s,m,seconds);
   goalTitle(s,m);
  }else if(m.mode==='finished'||m.mode==='intermission')result(s,m);
  else{
   scoreboard(s,m,seconds);
   if(m.mode==='faceoff')startingLines(s,m);
   if(m.mode==='goalieStop'&&s.cpuMatch){
    const keeper=s.players.find(p=>p.goalie&&p.saveType==='hold'&&p.action==='save');
    if(keeper)lower(tr('ВРАТАРЬ','GOALTENDER')+'  /  '+teamName(keeper.team,en),keeper,ease(Math.min(m.age,s.phaseTimer)/.24));
   }
  }
  if((m.mode==='opening'?m.time>=2.35:m.mode==='replay'||s.cpuMatch)){
   const y=top+8;
   const x=width-192-safe;
   rect(x-14,y-8,186,44,'#061425bd');brand(x,y,25);
  }
 }
 return {screen,draw,reset,observe:credits.observe};
}
