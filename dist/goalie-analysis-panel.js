import {RINK} from './rink.js';
import {goalMap,goalieForPreview} from './goalie-shot-analysis.js';
import {goalZone} from './goalie-shot-stats.js';
import {simulateGoalieShot} from './goalie-shot-trials.js';

const percent=x=>x==null?'Нет данных':`${(x*100).toFixed(1)}%`;
const copy=x=>JSON.parse(JSON.stringify(x));
function snapshot(engine){
 const state={players:copy(engine.state.players),puck:copy(engine.state.puck),attack:{...engine.state.attack},playerTeam:engine.state.playerTeam};
 return {rosters:engine.rosters,options:{...engine.options,skillStorage:null},elapsed:engine.elapsed,state,player:id=>state.players.find(p=>p.id===id)};
}

export function createGoalieAnalysisPanel({getEngine}){
 const button=document.createElement('button');button.className='glass-btn';button.textContent='АНАЛИЗ ВРАТАРЯ';document.querySelector('.game-actions').append(button);
 const panel=document.createElement('section');panel.className='goalie-analysis';panel.hidden=true;panel.setAttribute('aria-label','Анализ вратаря');
 panel.innerHTML=`<div class="ga-head"><strong>АНАЛИЗ ВРАТАРЯ</strong><button data-ga="close" aria-label="Закрыть">×</button></div>
 <div class="ga-controls"><label>Вратарь <select data-ga="goalie"></select></label><label>Сетка <select data-ga="grid"><option value="3">9 зон</option><option value="15">15 × 10</option></select></label>
 <label>Стойка <select data-ga="stance"><option value="live">Как в матче</option><option value="ready">Основная</option><option value="butterfly">Бабочка</option><option value="rvh">У штанги · RVH</option></select></label>
 <label>Бросок <select data-ga="type"><option value="28">Кистевой</option><option value="38">Щелчок</option><option value="27">Бэкхенд</option><option value="24">Подправление · приближение</option></select></label>
 <label>Скорость, м/с <input data-ga="speed" type="number" min="5" max="55" step="1" value="28"></label><label>Источник шайбы <select data-ga="source"><option value="live">Текущая позиция</option><option value="manual">Задать координаты</option></select></label><label>Статистика <select data-ga="scope"><option value="match">Этот матч</option><option value="history">Сохранённая история</option></select></label>
 <label>Шайба X, м <input data-ga="x" type="number" min="-29" max="29" step=".5" value="10"></label><label>Шайба Z, м <input data-ga="z" type="number" min="-12" max="12" step=".5" value="0"></label></div>
 <p class="ga-note">Текущая игровая зона контакта: красное — перекрыто, зелёное — открыто, серое — траектория не достигла ворот. Пунктир показывает положение центра вратаря. Коллизии экипировки объединены; это не карта по костям модели.</p>
 <canvas data-ga="map" width="450" height="300" tabindex="0" aria-label="Карта ворот, выберите точку мышью"></canvas>
 <p data-ga="geometry"></p><canvas data-ga="trajectory" width="450" height="110" aria-label="Траектория шайбы сверху"></canvas>
 <p data-ga="selected"></p><button data-ga="run">Симулировать выбранный бросок · 32 раза</button><p data-ga="result">Вероятность гола и сейва: нет расчёта.</p>
 <p class="ga-note">Эксперимент: реальные шаги игровой физики с разбросом и реакцией вратаря. Игроки сохраняют начальное движение, их ИИ и судейство выключены; число прогонов мало. Тип задаёт начальную скорость, индивидуальная модель подправления не рассчитывается.</p>
 <p data-ga="stats"></p><p data-ga="zone"></p><p class="ga-note">Сейв в статистике учитывается, когда свободная траектория после точки контакта прогнозируется в створ. Это приближение; xG не вычисляется. Масса шайбы и её наклон в игровой физике не моделируются.</p>`;
 document.body.append(panel);const q=name=>panel.querySelector(`[data-ga="${name}"]`),canvas=q('map'),traj=q('trajectory');
 let map=null,goalieId=null,lastEngine=null,selected={row:1,col:1},generation=0,accumulator=0,signature='',resultText='Вероятность гола и сейва: нет расчёта.';
 function goalies(e){return e?.state.players.filter(p=>p.goalie)||[];}
 function syncGoalies(e){const list=goalies(e),old=q('goalie').value;if(!list.some(p=>p.id===old)){q('goalie').replaceChildren(...list.map(p=>new Option(`${p.team} · ${p.lastName||p.name}`,p.id)));q('goalie').value=list.find(p=>p.team!==e.state.playerTeam)?.id||list[0]?.id||'';}return list.find(p=>p.id===q('goalie').value);}
 function inputs(e,g){const manual=q('source').value==='manual',x=Number(q('x').value),z=Number(q('z').value);return {origin:manual?{x:Number.isFinite(x)?Math.max(-29,Math.min(29,x)):10,y:RINK.puckHalfHeight,z:Number.isFinite(z)?Math.max(-12,Math.min(12,z)):0}:{x:e.state.puck.x,y:e.state.puck.y,z:e.state.puck.z},speed:Math.max(5,Math.min(55,Number(q('speed').value)||28)),stance:q('stance').value,goalie:goalieForPreview(g,q('stance').value)};}
 function invalidate(){generation++;resultText='Расчёт устарел. Запустите симуляцию заново.';q('result').textContent=resultText;signature='';}
 function draw(){
  if(!map)return;const ctx=canvas.getContext('2d'),w=canvas.width/map.columns,h=canvas.height/map.rows;ctx.clearRect(0,0,canvas.width,canvas.height);
  for(const c of map.cells){const y=canvas.height-(c.row+1)*h;ctx.fillStyle=!c.goal?'#5b6674':c.collision?'#b65159':'#4aa982';ctx.fillRect(c.col*w+1,y+1,w-2,h-2);}
  const e=getEngine(),g=goalies(e).find(p=>p.id===goalieId);if(g){const x=(g.z+RINK.goalHalfWidth)/(2*RINK.goalHalfWidth)*canvas.width;ctx.save();ctx.setLineDash([5,4]);ctx.strokeStyle='#e2edf4aa';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke();ctx.restore();}
  ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.strokeRect(selected.col*w+2,canvas.height-(selected.row+1)*h+2,w-4,h-4);
  const cell=map.cells.find(c=>c.row===selected.row&&c.col===selected.col);if(!cell)return;
  q('selected').textContent=`Точка: бок ${cell.target.z.toFixed(2)} м · высота ${cell.target.y.toFixed(2)} м · ${!cell.goal?'траектория мимо':cell.collision?'перекрыто: '+cell.collision:'открыта в текущем положении'}.`;
  const summary=g?e.goalieShotStats.summary(g.id,{currentMatch:q('scope').value==='match'}):null,zone=goalZone(cell.target.z,cell.target.y);
  if(summary){const zs=zone?summary.zones[zone.row*3+zone.col]:null;q('stats').textContent=`${q('scope').value==='match'?'За матч':'За сохранённые матчи'}: в створ ${summary.shots}, сейвы ${summary.saves}, голы ${summary.goals}; SV ${percent(summary.saveRate)} · GA ${percent(summary.goalRate)}.${e.goalieShotStats.storageError?' '+e.goalieShotStats.storageError+'.':''}`;q('zone').textContent=zs?`Выбранная зона: броски ${zs.shots}, голы ${zs.goals}, GA ${percent(zs.goalRate)}.`:'';}
  const t=traj.getContext('2d');t.fillStyle='#0b1827';t.fillRect(0,0,traj.width,traj.height);const goalX=g?-e.state.attack[g.team]*RINK.goalLineX:0,from=cell.initial,points=cell.trajectory;
  const lo=Math.min(from.x,goalX)-1,hi=Math.max(from.x,goalX)+1,px=x=>12+(x-lo)/(hi-lo)*(traj.width-24),pz=z=>traj.height/2-z*4;
  t.strokeStyle='#d6e4ed';t.lineWidth=2;t.beginPath();for(let i=0;i<points.length;i++){const p=points[i];if(i)t.lineTo(px(p.x),pz(p.z));else t.moveTo(px(p.x),pz(p.z));}t.stroke();t.strokeStyle='#ec7379';t.beginPath();t.moveTo(px(goalX),pz(-RINK.goalHalfWidth));t.lineTo(px(goalX),pz(RINK.goalHalfWidth));t.stroke();
 }
 function update(dt){
  if(panel.hidden)return;const e=getEngine();if(!e){q('geometry').textContent='Начните матч, чтобы открыть анализ.';return;}
  if(e!==lastEngine){generation++;lastEngine=e;signature='';q('result').textContent='Новый матч: запустите расчёт заново.';}
  const g=syncGoalies(e);if(!g){q('geometry').textContent='На льду нет вратаря.';return;}goalieId=g.id;accumulator+=dt;if(accumulator<.75&&signature)return;accumulator=0;
  const i=inputs(e,g),columns=Number(q('grid').value),rows=columns===3?3:10;
  const sig=[g.id,g.x.toFixed(2),g.z.toFixed(2),g.heading.toFixed(2),(g.goalieSaveDrop||0).toFixed(2),(g.goaliePostBlend||0).toFixed(2),i.origin.x.toFixed(2),i.origin.z.toFixed(2),i.origin.y.toFixed(2),i.speed,i.stance,columns].join(':');
  if(sig!==signature){signature=sig;map=goalMap(e,i.goalie,{origin:i.origin,speed:i.speed,columns,rows});selected.row=Math.max(0,Math.min(rows-1,selected.row));selected.col=Math.max(0,Math.min(columns-1,selected.col));q('geometry').textContent=`Открыто по текущей игровой области контакта: ${percent(map.openness)} (${map.open} из ${map.valid} достижимых точек). Это не вероятность гола.`;}
  draw();
 }
 button.onclick=()=>{panel.hidden=!panel.hidden;if(panel.hidden){generation++;return;}signature='';accumulator=1;update(0);};
 q('close').onclick=()=>{panel.hidden=true;generation++;};
 for(const name of ['goalie','grid','stance','speed','source','x','z'])q(name).onchange=invalidate;
 q('scope').onchange=draw;
 q('type').onchange=()=>{q('speed').value=q('type').value;invalidate();};
 canvas.onclick=event=>{if(!map)return;const rect=canvas.getBoundingClientRect();selected.col=Math.min(map.columns-1,Math.max(0,Math.floor((event.clientX-rect.left)/rect.width*map.columns)));selected.row=Math.min(map.rows-1,Math.max(0,Math.floor((rect.bottom-event.clientY)/rect.height*map.rows)));invalidate();draw();};
 q('run').onclick=()=>{
  const e=getEngine(),g=goalies(e).find(p=>p.id===goalieId),cell=map?.cells.find(c=>c.row===selected.row&&c.col===selected.col);if(!e||!g||!cell)return;
  const i=inputs(e,g),source=snapshot(e),token=++generation,total=32,counts={goal:0,save:0,miss:0,block:0,unresolved:0},started=e.elapsed;let n=0;
  q('result').textContent='Расчёт 0 / 32…';
  function step(){if(token!==generation||panel.hidden)return;try{const r=simulateGoalieShot(source,g.id,{origin:i.origin,target:cell.target,speed:i.speed,stance:i.stance,seed:20261027+n});counts[r.outcome]++;n++;q('result').textContent=`Расчёт ${n} / ${total}…`;if(n<total){requestAnimationFrame(step);return;}resultText=`Снимок ${started.toFixed(1)} с · из ${total}: голы ${counts.goal} (${percent(counts.goal/total)}), сейвы ${counts.save} (${percent(counts.save/total)}), блоки ${counts.block}, мимо ${counts.miss}, не определено ${counts.unresolved}.`;q('result').textContent=resultText;}catch(error){q('result').textContent='Расчёт не выполнен: '+error.message;}}
  requestAnimationFrame(step);
 };
 return {update,button,panel,disable(error){generation++;panel.hidden=true;button.disabled=true;button.title='Анализ недоступен: '+(error?.message||'ошибка');}};
}
