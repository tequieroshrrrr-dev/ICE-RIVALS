import * as T from './vendor/three.module.js';
import {HockeyRenderer} from './renderer.js';
import {TEAMS} from './data.js';
import {prewarmMatchModels} from './match-prewarm.js';
import {prepareMatchSkaters} from './match-rig48.js';
import {openingShift33} from './ir-player.js';
import {ACADEMY_SOURCES} from './academy-drills.js';
import {createTrainingSession,createSeries,lessons as drills,categories as groups,selectLessons,skillSeconds} from './academy-session.js';
import {GamepadControls} from './gamepad-controls.js';
import {gamepadContext} from './gamepad-bindings.js';
import {readGamepadSettings} from './gamepad-settings.js';
import {mergeAcademyInput} from './academy-input.js';
import {createCanvasRecorder} from './canvas-recording.js';

const $=id=>document.getElementById(id),url=new URL(location.href),canvas=$('academyCanvas');
const renderer=new HockeyRenderer(canvas,TEAMS);
renderer.setQuality('medium');
// The match presentation places four decorative officials at faceoff
// marks. Keep them out of the skating lanes of this practice-only scene.
renderer.atmosphere?.group.removeFromParent();
let selected=drills.find(d=>d.id===url.searchParams.get('drill'))||drills.find(d=>d.id==='sprint-stop');
let settings;
try{settings=readGamepadSettings(localStorage)}catch{settings=readGamepadSettings()}
const pad=new GamepadControls(settings),keys=new Set(),edges={};
let padContext='attack',session,ready=false,paused=false,cut=true,last=0,demo=true;
let generation=0,preparation=Promise.resolve(),completed=new Set();
try{completed=new Set(JSON.parse(localStorage.getItem('ice-rivals-academy-progress')||'[]'))}catch{}
const digits=i=>String(i).padStart(2,'0'),decimal=(n,d=1)=>n.toFixed(d).replace('.',',');
const roster=new Map();
const series=createSeries();
const isRush=()=>selected.category==='rush';
for(const code of ['RUS','CAN']){
 const group=document.createElement('optgroup');
 group.label=code==='RUS'?'Россия':'Канада';
 for(const p of TEAMS[code].players){
  if(!p.ir40||TEAMS[code].goalies.includes(p.id)||p.position==='G')continue;
  roster.set(p.id,code);
  const name=({'rus-ovechkin':'Александр Овечкин','can-8478402':'Коннор Макдэвид'})[p.id]||p.name;
  group.append(new Option('№ '+p.number+'  '+name,p.id));
 }
 $('player').append(group);
}
const initial=url.searchParams.get('player');
$('player').value=roster.has(initial)?initial:'rus-ovechkin';
for(const g of groups)$('category').add(new Option(g.title,g.id));
$('category').value=selected.category;
for(const source of ACADEMY_SOURCES){
 const link=document.createElement('a');
 link.href=source.url;link.target='_blank';link.rel='noopener';link.textContent=source.title+' ↗';
 $('sources').append(link);
}
const visible=()=>selectLessons($('category').value);
const shortcuts=document.querySelectorAll('#shortcuts button');
function list(){
 const lessons=$('lessons');
 for(const b of shortcuts)b.setAttribute('aria-pressed',String(b.dataset.category===$('category').value));
 $('total').textContent=drills.filter(d=>completed.has(d.id)).length+' / '+drills.length+' пройдено';
 lessons.replaceChildren(...visible().map(d=>{
  const b=document.createElement('button'),number=document.createElement('b');
  b.dataset.drill=d.id;
  b.setAttribute('aria-current',String(d===selected));
  b.classList.toggle('done',completed.has(d.id));
  number.textContent=completed.has(d.id)?'✓':digits(drills.indexOf(d)+1);
  b.append(number,document.createTextNode(d.title));b.onclick=()=>choose(d);
  return b;
 }));
 lessons.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
const route=new T.Group(),markers=[];
renderer.scene.add(route);
const activeMaterial=new T.MeshBasicMaterial({color:0x008e79}),nextMaterial=new T.MeshBasicMaterial({color:0x6989aa,transparent:true,opacity:.65});
function rebuildRoute(){
 for(const m of markers)m.geometry.dispose();
 route.clear();markers.length=0;
 for(const [index,g] of selected.steps.entries()){
  if(!Number.isFinite(g.x)||!Number.isFinite(g.z))continue;
  const m=new T.Mesh(new T.TorusGeometry(g.radius||.85,.047,8,54),nextMaterial);
  m.rotation.x=-Math.PI/2;m.position.set(g.x,.055,g.z);m.userData.gate=index;
  markers.push(m);route.add(m);
 }
}
function clearInput(){
 keys.clear();for(const key of Object.keys(edges))delete edges[key];
 pad.reset();
}

// Keep a short, fixed-rate history of just the visible players and puck.
// Scrubbing never writes a playback pose into the running simulation.
const step=1/90,historyFrames=[];
let cursor=0,buffer=0;
function remember(){
 const s=session.state;
 historyFrames.push(structuredClone({players:s.players,puck:s.puck,phase:s.phase,timeLeft:s.timeLeft,
  controlledId:s.controlledId,academy:s.academy,score:s.score}));
 if(historyFrames.length>721)historyFrames.shift();
 cursor=historyFrames.length-1;
}
const shown=()=>historyFrames[cursor];
const focus=s=>s.players.find(p=>p.id===(s.controlledId||s.puck.owner)&&!p.goalie&&p.team===session.state.playerTeam)||s.players[0];
function seek(n){
 if(!ready)return;
 paused=true;clearInput();cursor=Math.min(historyFrames.length-1,Math.max(0,n));cut=true;hud();
}
async function prepare(players,token){
 await renderer.modelReady;
 if(token!==generation)return;
 const missing=players.filter(p=>p.goalie?!renderer.skaterMeshes.get(p.id):!renderer.irActors?.get(p.ir40)?.updateWear);
 if(missing.length){
  const sub=Object.fromEntries(['RUS','CAN'].map(code=>[code,{...TEAMS[code],
    players:TEAMS[code].players.filter(p=>missing.some(q=>q.id===p.id))}]));
  await prewarmMatchModels(renderer,sub);
  await prepareMatchSkaters(renderer,sub);
  await openingShift33(renderer,missing.filter(p=>p.goalie));
 }
 if(token!==generation)return;
 for(const p of players){
  if(p.goalie)continue;
  const a=renderer.irActors?.get(p.ir40);
  if(!a?.head||!a.updateWear||!a.wrists)throw Error('Модель не готова · '+p.id);
 }
 renderer.resize();last=performance.now();cut=true;ready=true;$('loading').hidden=true;
}
function choose(drill){
 if(drill.category==='rush'&&!isRush())$('camera').value='overview';
 selected=drill;
 const playerId=$('player').value,playerTeam=roster.get(playerId);
 $('flag').className=playerTeam==='CAN'?'can':'';$('flag').textContent=playerTeam==='CAN'?'✦':'';
 ready=false;paused=false;buffer=0;historyFrames.length=0;clearInput();
 session=createTrainingSession({playerTeam,playerId,drillId:drill.id,rosters:TEAMS,demo,
  seed:isRush()?crypto.getRandomValues(new Uint32Array(1))[0]:51017});
 padContext=gamepadContext(session.state,'attack');remember();
 url.searchParams.set('player',playerId);url.searchParams.set('drill',drill.id);
 history.replaceState(null,'',url);
 rebuildRoute();list();hud();
 const token=++generation,players=session.state.players;
 $('loading').hidden=false;$('loading').textContent='Готовим лёд и форму…';
 preparation=preparation.then(()=>prepare(players,token)).catch(error=>{
   if(token===generation)$('loading').textContent='Ошибка загрузки. '+error.message;
   console.error(error);
 });
 canvas.focus({preventScroll:true});
}
$('player').onchange=()=>choose(selected);
$('category').onchange=()=>{
 const items=visible();
 if(items.includes(selected))list();else choose(items[0]);
};
for(const b of shortcuts)b.onclick=()=>{
 $('category').value=b.dataset.category;
 $('category').onchange();
};
$('demo').onclick=()=>{demo=true;choose(selected)};
$('manual').onclick=()=>{demo=false;$('camera').value='overview';choose(selected)};
$('restart').onclick=()=>choose(selected);
$('next').onclick=()=>{const items=visible();choose(items[(items.indexOf(selected)+1)%items.length])};
$('pause').onclick=()=>{
 if(!ready)return;
 if(session.completed&&cursor===historyFrames.length-1){choose(selected);return}
 paused=!paused;clearInput();cut=true;hud();
};
$('scrub').oninput=()=>seek(Number($('scrub').value));
$('prev-frame').onclick=()=>seek(cursor-1);
$('next-frame').onclick=()=>{
 if(!ready)return;
 if(cursor===historyFrames.length-1&&!session.completed){
  session.tick(step,input());
  if(!session.state.academy.waiting)remember();
  seek(cursor);
 }
 else seek(cursor+1);
};
$('camera').onchange=()=>{cut=true;canvas.focus({preventScroll:true})};
$('tempo').onchange=()=>canvas.focus({preventScroll:true});
const recorder=createCanvasRecorder(canvas,{filename:'ice-rival-training',maxSeconds:60,onState(active,error){
 $('record').textContent=error||(active?'Стоп':'Запись');$('record').classList.toggle('active',active);
}});
$('record').onclick=()=>{try{recorder.toggle()}catch(error){$('record').textContent=error.message}};
const actionCodes={KeyX:'passPressed',KeyG:'dekePressed',KeyF:'checkPressed'};
window.addEventListener('keydown',event=>{
 if(/INPUT|SELECT|TEXTAREA/.test(event.target.tagName))return;
 const code=event.code;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code))event.preventDefault();
 if(!keys.has(code)){
  if(actionCodes[code])edges[actionCodes[code]]=true;
  if(code==='KeyR')choose(selected);
  if(code==='Escape'||code==='KeyP')$('pause').click();
  if(code==='Comma')$('prev-frame').click();
  if(code==='Period')$('next-frame').click();
 }
 keys.add(code);
});
window.addEventListener('keyup',e=>{if(keys.has(e.code)&&e.code==='Space')edges.shootReleased=true;keys.delete(e.code)});
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ready){paused=true;clearInput();hud()}});
function input(){
 padContext=gamepadContext(session.state,padContext);
 const gp=pad.read(navigator.getGamepads?.()||[],{enabled:ready,shootout:true,context:padContext});
 if(gp.pausePressed)$('pause').click();
 if(gp.retryPressed)choose(selected);
 if(gp.cameraPressed){const camera=$('camera');camera.selectedIndex=(camera.selectedIndex+1)%camera.options.length;cut=true}
 if(gp.slowPressed)$('tempo').value=$('tempo').value==='1'?'0.5':'1';
 $('device').textContent=gp.supported?'Геймпад':'Клавиатура';
 return mergeAcademyInput({gamepad:gp,keys,edges,gate:session.currentGate});
}
function camera(p){
 const mode=$('camera').value;
 const aspect=renderer.camera.aspect;
 if(mode==='overview'){
  if(isRush()){
   // Fit the unit, puck and goal line, keeping +X to the right for WASD.
   const state=shown(),xs=[26,state.puck.x],zs=[0,state.puck.z];
   for(const q of state.players){xs.push(q.x);zs.push(q.z)}
   const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs);
   const x=(l+r)/2,z=(t+b)/2,h=Math.max(11,(r-l+6)/aspect,b-t+5);
   return {position:[x,h,z+h*.58],target:[x,.4,z],fov:51,cut};
  }
  const h=12*Math.max(1,1.35/aspect);
  return {position:[p.x,h,p.z+h*.64],target:[p.x,.4,p.z],fov:49,cut};
 }
 const h=p.heading||0,c=Math.cos(h),s=Math.sin(h),hand=p.shootsCatches==='R'?1:-1;
 if(mode==='hands'){
  // HockeyRenderer reads the camera after posing the skater. Focus on
  // the actual moving gloves, including after a single step backwards.
  const aim=()=>{
   const a=renderer.irActors?.get(p.ir40);
   if(!a?.mesh.visible||!a.wrists)return [p.x+c*.55,1,p.z+s*.55];
   const {upper,lower}=a.wrists;
   const centre=upper.group.getWorldPosition(new T.Vector3());
   return centre.lerp(lower.group.getWorldPosition(new T.Vector3()),.5).toArray();
  };
  const d=1.64*Math.max(1,1.35/aspect);
  return {get target(){return aim()},get position(){
   const [x,y,z]=aim();return [x+d*(.94*c-.34*s*hand),y+.25,z+d*(.94*s+.34*c*hand)];
  },fov:33,cut};
 }
 const [x,y,z,level,lead,fov]={
  angle:[3.4,1.59,2.6*hand,.9,.25,32],side:[0,1.26,4.4*hand,.89,.47,32],
  front:[4.55,1.35,0,.9,.1,32],back:[-4.35,1.39,0,.9,0,32],
  skates:[1.18,.38,2.5*hand,.32,.18,24]
 }[mode];
 const d=Math.max(1,1.32/aspect);
 return {position:[p.x+c*(lead+x*d)-s*z*d,y,p.z+s*(lead+x*d)+c*z*d],target:[p.x+c*lead,level,p.z+s*lead],fov,cut};
}
function cue(a){
 const g=a.currentGate;
 if(isRush()){
  if(a.completed)return a.reason+'. Пасы '+a.metrics.passes+' · Броски '+a.metrics.shots+' · Сейвы '+a.metrics.saves+'. '+(demo?'Теперь нажми «Я выполняю».':'R — новая попытка.');
  if(a.waiting)return 'Начни движение на D. Забей за 15 секунд до потери шайбы. X — пас, G — финт, пробел — бросок.';
  return g.cue;
 }
 if(a.completed&&!a.success)return a.reason+'. Нажми R для повтора.';
 if(a.completed)return demo?'Показ завершён. Выбери «Я выполняю» или разбери движение по кадрам.':'Зачёт. Посмотри свою попытку или переходи к следующему упражнению.';
 if(g?.cue)return g.cue;
 return ({
  route: g?.mode==='backward'?'Пройди кольцо спиной вперёд. Сохраняй направление корпуса.':
   g?.requireDeke?'С шайбой разгонись, нажми G и пройди кольцо после финта.':'Пройди зелёное кольцо'+(selected.puck?' с шайбой':'')+'.',
  glide:'Отпусти направление и сохрани скорость накатом.',
  stop:'Нажми против хода и отпусти направление, когда коньки остановятся.',
  pivot:'Продолжай движение вправо во время разворота корпуса.',
  handling:'Чередуй Q и E или отклоняй правый стик влево и вправо. Перекладок — '+a.metrics.handlingTransfers+' из '+g?.transfers+'.',
  'board-return':'Остановись и нажми X. Подбери отскок от борта.',
  'pass-return':selected.activity==='pass-follow'?'Нажми X, откройся в сторону партнёра и прими пас.':'Нажми X и прими обратную передачу партнёра.',
  receive:g?.moving?'Двигайся вправо и прими пас на ходу.':'Прими передачу партнёра.',
  score:'Направь крюк к воротам и брось пробелом. Для кистевого быстро отпусти клавишу.',
  pickup:'Подъедь к свободной шайбе и подбери её крюком.',
  'poke-retrieve':'Сблизься с соперником, нажми F и подбери выбитую шайбу.'
 })[g?.kind]||selected.instructions[0];
}
function hud(){
 const a=shown().academy,p=focus(shown()),t=a.metrics.elapsed,score=series(session);
 const end=historyFrames.length-1;
 $('lesson-index').textContent='Упражнение '+digits(drills.indexOf(selected)+1)+' / '+drills.length;
 $('lesson-title').textContent=selected.title;
 $('speed').textContent=decimal(Math.hypot(p.vx,p.vz));
 $('elapsed').textContent=decimal(Math.max(0,(selected.limit||skillSeconds)-t));
 $('progress').textContent=isRush()?a.metrics.passes+' / '+a.metrics.shots:a.gateIndex+' / '+a.totalGates;
 $('metric-label').textContent=isRush()?'пас / бросок':'этапы';
 $('series').textContent=score.wins+' / '+score.attempts;
 $('meter').style.width=((isRush()?Math.max(0,1-t/selected.limit):a.progress)*100)+'%';
 $('demo').classList.toggle('selected',demo);$('manual').classList.toggle('selected',!demo);
 $('mode-label').textContent=cursor<end?'Повтор':a.completed?(demo?'Показ окончен':a.success?'Зачёт':'Без зачёта'):paused?'Пауза':a.waiting?'Старт по движению':demo?'Показ тренера':'Твоя попытка';
 $('cue').textContent=cue(a);
 $('pause').textContent=cursor===end&&session.completed?'Сначала':paused?'Продолжить':'Пауза';
 $('scrub').max=end;$('scrub').value=cursor;
 $('clock').textContent=decimal(t,2)+' с';
 $('prev-frame').disabled=cursor===0;$('next-frame').disabled=cursor===end&&session.completed;
 if(!demo&&a.completed&&a.success&&!completed.has(selected.id)){
  completed.add(selected.id);
  try{localStorage.setItem('ice-rivals-academy-progress',JSON.stringify([...completed]))}catch{}
  list();
 }
}
let hudAt=0;
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.min(.075,Math.max(0,(now-last)/1000));last=now;
 if(!ready)return;
 const controls=input();
 if(!ready)return;
 const simDt=paused?0:dt*Number($('tempo').value);
 let moved=false;
 buffer+=simDt;
 while(buffer+1e-10>=step){
  if(cursor<historyFrames.length-1)cursor++;
  else if(!session.completed){
   session.tick(step,controls);
   if(session.state.academy.waiting){buffer=0;break}
   remember();
   for(const k of Object.keys(controls))if(/Pressed$|Released$|^cancelShot$/.test(k))controls[k]=false;
  }else {buffer=0;break}
  buffer-=step;moved=true;
 }
 if(!moved&&!paused&&!session.completed){
  for(const [k,v] of Object.entries(controls))if(v&&/Pressed$|Released$|^cancelShot$/.test(k))edges[k]=v;
 }
 if(!cut&&!moved)return;
 const state=shown(),a=state.academy;
 for(const mesh of markers){
  mesh.material=mesh.userData.gate===a.gateIndex?activeMaterial:nextMaterial;
  mesh.visible=mesh.userData.gate>=a.gateIndex;
 }
 renderer.render({...session.state,...state},simDt,{camera:camera(focus(state))});
 if(cut||a.completed||now-hudAt>80){hud();hudAt=now}
 cut=false;
}
new ResizeObserver(()=>{renderer.resize();cut=true}).observe($('viewport'));
if(isRush())$('camera').value='overview';
choose(selected);requestAnimationFrame(frame);
