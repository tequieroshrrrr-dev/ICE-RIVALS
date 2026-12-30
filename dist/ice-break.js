import {IceRun,TARGET,SECONDS,SWATH,finishBreak,screenDirection,stickInput} from './ice-run.js';
import {rinkView} from './ice-run-view.js';

const recordKey='ice-rival:resurface:60:v1';
export function createIceBreak({ice,tracks,audio,toggle,onReturn}){
 const dialog=document.createElement('dialog');
 dialog.id='iceBreak';dialog.setAttribute('aria-label','Заливка льда');
 dialog.innerHTML=`
 <div class="ir-break">
  <header><div><small data-label>ICE RIVAL</small><h2>Заливка льда</h2></div>
    <div class="ir-stats"><div><small>Залито</small><b data-pct>0%</b></div><div><small>Время</small><b data-time>1:00</b></div></div>
    <button data-pause hidden aria-label="Пауза">Ⅱ</button><button data-audio aria-label="Звук">Звук</button><button data-exit>К матчу</button>
  </header>
  <div class="ir-bar"><div></div><i></i></div>
  <div class="ir-stage">
   <div class="ir-field"><canvas aria-label="Заливка катка"></canvas></div>
   <div class="ir-stick" aria-label="Стик управления машиной">
    <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M45 12 50 7 55 12 M88 45 93 50 88 55 M45 88 50 93 55 88 M12 45 7 50 12 55"/></svg>
    <i></i>
   </div>
   <div class="ir-message">
    <small data-over>МИНИ-ИГРА</small>
    <h3 data-title>Залей 80% катка за минуту</h3>
    <p data-copy></p>
    <div class="ir-actions"><button data-go>Залить лёд</button><button data-skip>Продолжить матч</button></div>
   </div>
  </div>
  <footer><span>Стик или WASD</span><strong data-best>Рекорд 0%</strong></footer>
 </div>`;
 document.body.append(dialog);
 const el=q=>dialog.querySelector(q),field=el('canvas'),go=el('[data-go]'),skip=el('[data-skip]'),exit=el('[data-exit]'),sound=el('[data-audio]');
 const keys=new Set(),pauseButton=el('[data-pause]');
 const pctText=el('[data-pct]'),clock=el('[data-time]'),bar=el('.ir-bar div'),highScore=el('[data-best]');
 function label(node,value){if(node.textContent!==value)node.textContent=value;}
 let engine,period,run,mode='off',timer=0,paint,best=0,paused=false,buttonHeld=false,updated=false;
 try{best=Number(localStorage.getItem(recordKey))||0;}catch{}
 const clear=()=>{resetPointer();keys.clear();};
 function show(title,description,button,hint){
  dialog.classList.remove('driving');pauseButton.hidden=true;el('.ir-message').hidden=false;el('[data-title]').textContent=title;el('[data-copy]').textContent=description;
  el('[data-over]').textContent=hint;go.textContent=button;skip.textContent=engine?'Продолжить матч':'В меню';
  go.focus({preventScroll:true});
 }
 function display(){
  const pct=run.percent,n=Math.ceil(run.left);
  if(pctText.textContent!==pct.toFixed(1)+'%'){
   pctText.textContent=pct.toFixed(1)+'%';bar.style.width=pct+'%';
  }
  label(clock,Math.floor(n/60)+':'+String(n%60).padStart(2,'0'));
  label(highScore,'Рекорд '+best.toFixed(1)+'%');
  dialog.classList.toggle('ir-last',n<=10);dialog.classList.toggle('ir-won',pct>=TARGET);
  label(sound,audio.muted?'Без звука':'Звук вкл.');
 }
 function reset(){
  run=new IceRun();paint=rinkView(field,ice,tracks?.texture.image);updated=false;
  display();paint(run,0);
 }
 function open(match=null){
  if(mode!=='off')return;
  engine=match;period=engine?.state.period;mode='offer';clear();paused=false;
  timer=engine?(engine.state.cpuMatch?10:14):Infinity;
  el('[data-label]').textContent=engine?'ПЕРЕРЫВ  /  '+period+'  •  РОС '+engine.state.score.RUS+' — '+engine.state.score.CAN+' КАН':'ICE RIVAL  /  ТРЕНИРОВКА';
  exit.textContent=engine?'К матчу':'В меню';
  reset();dialog.showModal();
  show('Залей '+TARGET+'% катка за минуту','Управляй стиком или WASD. Чем сильнее отклоняешь стик, тем быстрее едешь.','Залить лёд','МИНИ-ИГРА  /  '+SECONDS+' СЕК');
 }
 function apply(){
  if(!updated&&run.path.length){tracks?.clearPath(run.path,SWATH);updated=true;}
 }
 function leave(){
  if(mode==='off')return;
  apply();clear();mode='off';dialog.close();
  if(engine)finishBreak(engine,period);
  engine=null;paint=null;run=null;onReturn();
 }
 function start(){
  if(mode==='off'||mode==='run')return;
  audio.unlock();if(mode==='result')reset();
  clear();mode='run';paused=false;pauseButton.hidden=false;dialog.classList.add('driving');el('.ir-message').hidden=true;
  field.focus({preventScroll:true});
 }
 function pause(){
  if(mode!=='run')return;
  paused=true;mode='pause';brake();show('Таймер остановлен','Залито '+run.percent+'% льда.','Продолжить заезд','ПАУЗА');
 }
 function result(){
  mode='result';apply();clear();
  const record=run.percent>best;
  if(record){best=run.percent;try{localStorage.setItem(recordKey,String(best));}catch{}}
  timer=engine?7:Infinity;
  audio.play('period');
  show(run.percent+'% льда залито',Math.round(run.distance)+' м за '+Math.round(SECONDS-run.left)+' с · '+(run.percent>=TARGET?'Цель достигнута!':'Цель — '+TARGET+'%'),engine?'Продолжить матч':'Ещё заезд',record?'НОВЫЙ РЕКОРД':'РЕЗУЛЬТАТ');
  if(engine)skip.hidden=true;
 }
 function main(){if(mode==='result'&&engine)leave();else start();}
 // A single captured finger owns the stick, including when it moves off the pad.
 const vertical=matchMedia('(orientation:portrait)');
 const stick=el('.ir-stick'),knob=el('.ir-stick i');
 let pointerId=null,stickVector=null,geometry;
 function resetPointer(){
  const held=pointerId;
  pointerId=null;stickVector=null;geometry=null;
  knob.style.transform='';stick.classList.remove('held');
  if(held!==null&&stick.hasPointerCapture(held))stick.releasePointerCapture(held);
 }
 function moveStick(e){
  if(e.pointerId!==pointerId)return;
  const x=(e.clientX-geometry.cx)/geometry.radius,y=(e.clientY-geometry.cy)/geometry.radius;
  const scale=geometry.radius/Math.max(1,Math.hypot(x,y));
  knob.style.transform='translate('+x*scale+'px,'+y*scale+'px)';
  stickVector=stickInput(x,y);
 }
 field.tabIndex=-1;
 stick.oncontextmenu=e=>e.preventDefault();
 stick.onpointerdown=e=>{
  if(mode!=='run'||pointerId!==null||e.button!==0)return;
  e.preventDefault();audio.unlock();
  const r=stick.getBoundingClientRect();
  geometry={cx:r.left+r.width/2,cy:r.top+r.height/2,radius:r.width*.31};
  pointerId=e.pointerId;stick.setPointerCapture(pointerId);
  stick.classList.add('held');moveStick(e);
 };
 stick.onpointermove=moveStick;
 stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
  if(e.pointerId===pointerId)resetPointer();
 };
 function brake(){clear();run.speed=0;run.side=0;}
 vertical.addEventListener('change',()=>{if(mode==='run')brake();});
 const handleKey=e=>{
  if(mode==='off')return;
  e.stopImmediatePropagation();
  if(e.code==='Tab')return;
  if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(e.code))return;
  e.preventDefault();
  if(e.type==='keyup'){keys.delete(e.code);return;}
  if(e.repeat)return;
  if(e.code==='Escape'){if(mode==='run')pause();else if(paused)start();else leave();return;}
  if(e.code==='Enter'||(e.code==='Space'&&mode!=='run')){main();return;}
  if(e.code==='KeyP'){if(mode==='run')pause();else if(mode==='pause')start();return;}
  keys.add(e.code);
 };
 window.addEventListener('keydown',handleKey,true);window.addEventListener('keyup',handleKey,true);
 window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 dialog.oncancel=e=>{e.preventDefault();if(mode==='run')pause();else leave();};
 pauseButton.onclick=pause;go.onclick=main;exit.onclick=skip.onclick=leave;
 sound.onclick=()=>{toggle();display();};
 function frame(dt){
  if(mode==='off')return;
  if(document.hidden){audio.interval?.stop();audio.level('motor',0);return;}
  let pad;
  try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);}catch{}
  const ok=pad?.buttons[0]?.pressed,back=pad?.buttons[1]?.pressed;
  const edge=(ok||back)&&!buttonHeld;buttonHeld=!!(ok||back);
  if(edge){if(back)leave();else main();if(mode==='off')return;}
  if(mode==='offer'||mode==='result'){
   timer-=dt;
   if(timer<=0){leave();return;}
   if(engine){
    const text='Продолжить матч · '+Math.ceil(timer);
    label(mode==='result'?go:skip,text);
   }
  }else if(mode==='run'){
   const held=k=>Number(keys.has(k));
   const x=held('KeyD')-held('KeyA'),y=held('KeyS')-held('KeyW');
   const input=stickVector||(x||y?{x,z:y}:stickInput(pad?.axes[0]||0,pad?.axes[1]||0));
   const v=screenDirection(input.x,input.z,vertical.matches);
   run.step(dt,v.x,v.z);paint(run,SECONDS-run.left);
   if(run.done)result();
  }
  display();
  audio.frame(engine?.state,null,dt,{running:mode==='run',speed:run.speed});
 }
 return {get active(){return mode!=='off';},open(e){skip.hidden=false;open(e);},frame};
}
