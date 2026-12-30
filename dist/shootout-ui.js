import {PUBLIC_SHOOTOUT} from './game-edition.js';
import {stepTargetAim} from './target-practice.js';
export function createShootoutControls({teams,getTeam,getEngine,onRestart,onSpeedChange}){
  const $=id=>document.getElementById(id),mode=$('gameMode');let slow=false,ready=false;
  const requestedMode=new URLSearchParams(location.search).get('mode');
  mode.value=PUBLIC_SHOOTOUT?'shootout':['shootout','targets'].includes(requestedMode)?requestedMode:'match';
  if(PUBLIC_SHOOTOUT){mode.disabled=true;mode.closest('label').hidden=true;}
  $('shootoutAutoplay').checked=new URLSearchParams(location.search).get('autoplay')==='1';
  const params=new URLSearchParams(location.search);
  $('matchCpuAutoplay').checked=params.get('cpuMatch')==='1';
  const cpuSeed=Number(params.get('seed'));
  if(Number.isInteger(cpuSeed)&&cpuSeed>=1&&cpuSeed<=4294967295)$('matchCpuSeed').value=String(cpuSeed);
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  function refreshPlayers(){
    const team=getTeam(),opponent=team==='RUS'?'CAN':'RUS';
    for(const [id,country,goalie]of [['shootoutShooter',team,false],['shootoutGoalie',opponent,true]]){
      const select=$(id),old=select.value,players=teams[country].players.filter(p=>(p.position==='G')===goalie);
      select.replaceChildren(...players.map(p=>new Option(`${p.number} · ${p.name}`,p.id)));
      if(players.some(p=>p.id===old))select.value=old;
    }
  }
  function syncMode(){
    const enabled=mode.value==='shootout'||mode.value==='targets',targets=mode.value==='targets';$('shootoutSetup').hidden=!enabled;$('periodOption').hidden=enabled;$('matchCpuSetup').hidden=enabled;
    $('shootoutGoalie').parentElement.hidden=targets;$('shootoutAutoplay').parentElement.hidden=targets;
    document.body.classList.toggle('shootout-setup-mode',enabled);
    text('gameFormat',targets?'МИШЕНИ · 5 МЕТРОВ':enabled?'1 нападающий × 1 вратарь':'5 × 5 + вратари');
    text('shootoutDescription',targets?'Попади во все шесть мишеней. После каждого броска шайба возвращается к игроку.':'Один игрок против вратаря. После гола, сейва или промаха начинается новая попытка.');
    const launch=targets?'БРОСКИ ПО МИШЕНЯМ ↗':enabled?($('shootoutAutoplay').checked?'ТЕСТ ИИ × ИИ ↗':'НАЧАТЬ БУЛЛИТЫ ↗'):($('matchCpuAutoplay').checked?'МАТЧ ИИ × ИИ ↗':'НАЧАТЬ МАТЧ ↗');
    if(ready)text('startBtn',launch.replace(' ↗',''));
  }
  $('shootoutAutoplay').onchange=syncMode;
  $('matchCpuAutoplay').onchange=syncMode;
  mode.onchange=()=>{syncMode();const url=new URL(location.href);if(mode.value!=='match')url.searchParams.set('mode',mode.value);else url.searchParams.delete('mode');history.replaceState(null,'',url);};
  function restart(){const engine=getEngine();if(engine?.state.paused||!engine?.restartShootout())return;onRestart();update(engine.state);}
  function toggleSlow(){if(!getEngine()?.state.shootout)return;slow=!slow;onSpeedChange();update(getEngine().state);}
  $('shootoutAgain').onclick=restart;$('shootoutSlow').onclick=toggleSlow;
  $('shootoutAuto').onclick=()=>{const engine=getEngine();if(engine?.state.paused||!engine?.setShootoutAutoplay(!engine.state.shootout.autoplay))return;onRestart();update(engine.state);};
  $('targetChoices').querySelectorAll('[data-target]').forEach(button=>button.onclick=()=>{const p=getEngine()?.state.shootout,id=Number(button.dataset.target);if(p?.targetPractice&&!p.targetsHit.includes(id)){p.selectedTarget=id;update(getEngine().state);}});
  $('targetAimControls').querySelectorAll('[data-aim]').forEach(button=>button.onclick=()=>{const engine=getEngine(),p=engine?.state.shootout;if(!p?.targetPractice||p.phase!=='active'||engine.state.paused)return;const direction=button.dataset.aim;stepTargetAim(p,{targetLeftPressed:direction==='left',targetRightPressed:direction==='right',targetUpPressed:direction==='up',targetDownPressed:direction==='down'},engine.state.attack[engine.state.playerTeam]);update(engine.state);});
  function update(state){
    const p=state?.shootout;$('shootoutHud').hidden=!p;document.body.classList.toggle('shootout-mode',!!p);
    if(!p)return;
    $('targetChoices').hidden=!p.targetPractice;$('targetChoices').style.display=p.targetPractice?'flex':'none';$('targetAimControls').hidden=!p.targetPractice;$('targetAimControls').style.display=p.targetPractice?'flex':'none';$('shootoutAuto').style.display=p.targetPractice?'none':'';$('targetAccuracy').hidden=!p.targetPractice;$('targetLastShot').hidden=!p.targetPractice;
    if(p.targetPractice){const dir=state.attack[state.playerTeam];$('targetChoices').querySelectorAll('[data-target]').forEach(button=>{const id=Number(button.dataset.target),hit=p.targetsHit.includes(id);button.disabled=hit;button.setAttribute('aria-pressed',String(id===p.selectedTarget));button.textContent=`${id+1} · ${id<2?'↑':id<4?'↓':'·'}${(id%2===0)===(dir>0)?'←':'→'}${hit?' ✓':''}`;});const aimedShots=p.targetStats.reduce((n,v)=>n+v.shots,0),hits=p.targetStats.reduce((n,v)=>n+v.hits,0),selected=p.targetStats[p.selectedTarget];const pct=(h,n)=>n?`${Math.round(h/n*100)}% (${h}/${n})`:'—';text('shootoutStatus',p.phase==='complete'?'ВСЕ МИШЕНИ ПОРАЖЕНЫ':p.phase==='result'?p.resultText:`БРОСКИ ПО МИШЕНЯМ · ПОПЫТКА ${p.attempt}`);text('shootoutStats',`Мишени ${p.targetsHit.length}/${p.targetStats.length} · Бросков ${p.totalShots}`);text('targetAccuracy',selected?`Цель ${p.selectedTarget+1}: ${pct(selected.hits,selected.shots)} · По выбранным: ${pct(hits,aimedShots)}`:'Выбери цель 1–6 для статистики; прицел двигай отдельно');const last=p.lastShot,lastStats=Number.isInteger(last?.aimId)?p.targetStats[last.aimId]:null;text('targetLastShot',last?(lastStats?`Цель ${last.aimId+1}: ${pct(lastStats.hits,lastStats.shots)} · ${last.hit?'попал':'мимо'}`:(last.hitId!==null?'Попал в тарелку':'Мимо тарелок'))+(last.impact?` · высота ${last.impact.y.toFixed(2)} м`:'')+' · жёлтая линия — полёт':'После броска появится линия полёта');text('shootoutAgain','НАЧАТЬ ЗАНОВО · R');text('shootoutSlow',slow?'СКОРОСТЬ ×0,5 · V':'СКОРОСТЬ ×1 · V');$('shootoutHud').querySelector('small').textContent='Прицел: Z/C и Q/E, крестовина или стрелки на экране · цель 1–6 — только статистика';return;}
    const pad=$('controlMode')?.value==='gamepad';
    text('shootoutStatus',p.phase==='result'?p.resultText:`${p.autoplay?'ИИ × ИИ':'БУЛЛИТЫ'} · ПОПЫТКА ${p.attempt}`);
    text('shootoutAuto',p.autoplay?'ОСТАНОВИТЬ ИИ-ТЕСТ':'ТЕСТ ИИ × ИИ');$('shootoutAuto').setAttribute('aria-pressed',String(p.autoplay));
    text('shootoutStats',`Голы ${p.goals} · Сейвы ${p.saves} · Мимо ${p.misses}`);
    text('shootoutAgain','ЗАНОВО · '+(pad?'Y / △':'R'));
    text('shootoutSlow',(slow?'СКОРОСТЬ ×0,5 · ':'СКОРОСТЬ ×1 · ')+(pad?'X / □':'V'));$('shootoutSlow').setAttribute('aria-pressed',String(slow));
    $('shootoutHud').querySelector('small').textContent=pad?'15 секунд · Options / Menu: пауза':'15 секунд на попытку · смена камеры сверху';
  }
  refreshPlayers();
  const requestedShooter=params.get('shooter');
  if([...$('shootoutShooter').options].some(option=>option.value===requestedShooter))$('shootoutShooter').value=requestedShooter;
  syncMode();
  return {refreshPlayers,update,restart,toggleSlow,setReady(){ready=true;syncMode();},resetSpeed(){slow=false;},get mode(){return PUBLIC_SHOOTOUT?'shootout':mode.value;},get options(){return {mode:PUBLIC_SHOOTOUT?'shootout':mode.value,shooterId:$('shootoutShooter').value,goalieId:$('shootoutGoalie').value,shootoutAutoplay:$('shootoutAutoplay').checked};},get timeScale(){return getEngine()?.state.shootout&&slow?.5:1;}};
}
