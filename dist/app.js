import {beginLap,endLap,openingUnits} from './opening-lap.js';
import {ui} from './language.js';
import {matchVersion} from './version34.js';
import {createCpuSeedSource} from './match-seed.js';
const cpuSeed=createCpuSeedSource();
import {createIceBreak} from './ice-break.js';
let iceBreak;
import {installGoalNetCheck} from './goal-net-check.js';
import {createPerformancePanel} from './runtime-diagnostics.js';
const updateDiagnostics=createPerformancePanel();
import {FixedStepClock} from './fixed-step-clock.js';
const physicsClock=new FixedStepClock();
import {RINK} from './rink.js';
import {prewarmMatchModels,warmMatchPasses} from './match-prewarm.js';
import {createPlayerBenches} from './player-benches.js';
import {installMobileControls} from './mobile-controls.js';
import {GameAudio} from './game-audio.js';
import {applyMatchKits} from './match-kits.js';
import {LineReview} from './line-review63.js';
import {createGoalReplay} from './goal-replay.js';
import {skipGoalPresentation,readGamepadPresentationSkip} from './goal-presentation-skip.js';
import {goalCelebrationCamera} from './goal-celebration-camera.js';
import {createShootoutControls} from './shootout-ui.js';
import {GamepadControls} from './gamepad-controls.js';
import {readGamepadSettings} from './gamepad-settings.js';
import {gamepadContext} from './gamepad-bindings.js';
import {gamepadHint} from './gamepad-hints.js';
import {createGamepadDiagnostics,GamepadLatencyProbe} from './gamepad-diagnostics.js';
import {PUBLIC_SHOOTOUT,shootoutPreparationTeams} from './game-edition.js';
import {readInputMode,saveInputMode,canReadGamepad} from './input-mode.js';
import {cameraRelativeStick} from './camera-relative-controls.js';
import {stepTargetAim} from './target-practice.js';
import {activeHudPlayer,playerHudName} from './player-hud.js';
import {createMatchLineupPicker} from './match-lineup-picker.js';
import {attachPhoto74} from './portraits74.js';
import {createTelecast59} from './telecast59.js';
const telecast=createTelecast59();
import {createIceHud} from './ice-view73.js';
const iceHud=createIceHud(document.getElementById('gameHud'));
import {createGoalieAnalysisPanel} from './goalie-analysis-panel.js';
import {createPlayerCloseupUI} from './player-closeup-ui.js';
let playerCloseup;
let activeGamepadContext='attack',lastGamepadHintSettings=null,lastGamepadHintContext='',lastGamepadHintMode='';
const gamepadShotMode=()=>controlMode==='gamepad-buttons'?'buttons':'stick';
function updateGamepadHint(){
 const mode=gamepadShotMode();if(lastGamepadHintSettings===gamepadControls.settings&&lastGamepadHintContext===activeGamepadContext&&lastGamepadHintMode===mode)return;
 lastGamepadHintSettings=gamepadControls.settings;lastGamepadHintContext=activeGamepadContext;lastGamepadHintMode=mode;
 const hint=document.querySelector('.pad-hint');if(hint){hint.textContent=gamepadHint(gamepadControls.settings,activeGamepadContext,mode);hint.dataset.context=activeGamepadContext;}
}
function openGamepadSettings(){gamepadReturnPanel=panel;if(engine){engine.cancelAction?.(engine.state.controlledId);engine.requireShotRelease=true;}gamepadControls.reset();showPanel('gamepadDiagnosticsPanel');gamepadDiagnostics?.open?.();}
const gamepadControls=new GamepadControls();
const gamepadProbe=new GamepadLatencyProbe();
const replay=createGoalReplay({angles:['attack','goal','cinematic'],beforeGoal:2.1,afterGoal:.4,cinematicRate:1});
const lineReview=new LineReview(replay);
let presentationPadHeld=false;
function skipPresentation(kind='auto'){
 if(!lineReview.skip()&&!endLap(engine)&&!skipGoalPresentation({engine,replay,kind}))return false;
 keys.clear();mobileControls?.clear();gamepadControls.reset();transient={};touchShot=false;touchSprint=false;touchMove={x:0,z:0};physicsClock.reset();updateHud();return true;
}
const gameAudio=new GameAudio();
document.addEventListener('visibilitychange',()=>{if(document.hidden)gameAudio.interval.stop();});
const liveMode=new URLSearchParams(location.search).get('tv')==='1';
let tv;
const $=id=>document.getElementById(id),keys=new Set();
const requestedCamera=new URLSearchParams(location.search).get('camera');
const openingCamera=requestedCamera==='near'?'nhlNear':requestedCamera==='nhl'||liveMode?'nhl':'ice73';
let TEAMS,SOURCES,renderer,engine,Engine,selectedTeam='RUS',camera=openingCamera,panel=null,returnPanel=null,muted=false,lastEvent=-1,lastPhase='',toastUntil=0,lastPortrait='',audioCtx,crowdGain;
let transient={},touchMove={x:0,z:0},touchShot=false,touchSprint=false,orientationBlocked=false,mobileControls,gamepadStatus='',last=performance.now(),accumulator=0,uiAccumulator=0;
let lineupPicker,shootoutControls,goalieAnalysis,gamepadDiagnostics,gamepadReturnPanel=null,lineupReturnPanel=null,preparingPlayers=false,startingMatch=false;const qa=new URLSearchParams(location.search).has('qa');
function kitStorage(){try{return qa?null:localStorage;}catch{return null;}}
let controlMode=readInputMode(kitStorage());
function setControlMode(value){controlMode=saveInputMode(kitStorage(),value);for(const id of ['controlMode','controlModePause'])$(id).value=controlMode;document.body.classList.toggle('controller-input',controlMode!=='keyboard');lastGamepadHintSettings=null;updateGamepadHint();keys.clear();mobileControls?.clear();gamepadControls.reset();transient={};gamepadStatus='';if(engine){engine.cancelAction?.(engine.state.controlledId);engine.requireShotRelease=true;}}
const safeText=(id,v)=>{const label=ui(v),node=$(id);if(node.textContent!==label)node.textContent=label;};
const clock=t=>{const n=Math.max(0,Math.ceil(t));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;};
function showPanel(id){if(id!=='playerCloseupPanel')playerCloseup?.close();panel=id;for(const p of ['pausePanel','helpPanel','rosterPanel','endPanel','lineupPanel','gamepadDiagnosticsPanel','playerCloseupPanel']){const el=$(p);if(el)el.hidden=p!==id;}$('modalRoot').hidden=!id;$('modalRoot').classList.toggle('player-inspection',id==='playerCloseupPanel');document.body.classList.toggle('inspecting-player',id==='playerCloseupPanel');engine?.setPaused(!!id||orientationBlocked);keys.clear();mobileControls?.clear();touchShot=false;touchSprint=false;touchMove={x:0,z:0};transient={};if(id)$(id).querySelector('button')?.focus();}
function closePanel(){if(preparingPlayers||startingMatch)return;if(panel==='gamepadDiagnosticsPanel'){const p=gamepadReturnPanel;gamepadReturnPanel=null;showPanel(p);}else if(panel==='lineupPanel'){showPanel(lineupReturnPanel);lineupReturnPanel=null;}else if(panel==='helpPanel'&&returnPanel){const p=returnPanel;returnPanel=null;showPanel(p);}else showPanel(null);}
async function chooseLineup(){
 if(!Engine||renderer?.modelStatus!=='ready'||preparingPlayers||startingMatch)return;
 lineupReturnPanel=engine?(engine.state.phase==='finished'?'endPanel':'pausePanel'):null;
 if(shootoutControls.mode==='match'){
  lineupPicker.open(selectedTeam);
  showPanel('lineupPanel');
  return;
 }
 preparingPlayers=true;
 try{
  if(PUBLIC_SHOOTOUT)await prewarmMatchModels(renderer,preparationTeams());
  await start();
 }catch(error){console.error(error);safeText('loadStatus','Не удалось подготовить игроков. Попробуйте снова.')}
 finally{preparingPlayers=false;}
}
function preparationTeams(){return PUBLIC_SHOOTOUT?shootoutPreparationTeams(TEAMS,selectedTeam,shootoutControls.options):TEAMS;}
function pause(){if(iceBreak?.active)return;if(!engine||engine.state.phase==='finished')return;if(panel==='pausePanel')return showPanel(null);if(panel)return;if($('watchSpeed33'))$('watchSpeed33').hidden=!engine.state.cpuMatch;$('pauseSeed').hidden=!engine.state.cpuMatch;
 if(engine.state.cpuMatch)$('pauseSeedCode').textContent=String(engine.options.seed);
 safeText('pauseScore',`Россия ${engine.state.score.RUS} — ${engine.state.score.CAN} Канада`);showPanel('pausePanel');}
function help(){returnPanel=panel==='pausePanel'?'pausePanel':null;showPanel('helpPanel');}
function menu(){$('lapHud').hidden=true;$('rink').style.opacity='';lineReview.reset();replay.clear();renderer?.endArenaShow59?.();telecast.reset();engine=null;window.hockey.engine=null;showPanel(null);shootoutControls?.update(null);$('menu').hidden=false;$('gameHud').hidden=true;document.body.classList.remove('playing');lastPhase='';lastEvent=-1;initAudio();}
async function start(rosters=TEAMS){if(!Engine||renderer?.modelStatus!=='ready'||startingMatch)return;startingMatch=true;try{const cpuMatch=shootoutControls.mode==='match'&&$('matchCpuAutoplay').checked,seed=cpuMatch?cpuSeed($('matchCpuSeed').value):Math.floor(Math.random()*2**31);const options={rosters,playerTeam:selectedTeam,difficulty:$('difficulty').value,periodSeconds:Number($('duration').value),seed,cpuMatch,skillStorage:kitStorage(),...shootoutControls.options};const prepare=()=>new Engine(options);
 const next=shootoutControls.mode==='match'?await (async()=>{
   safeText('loadStatus','Команды выходят на лёд…');
   const instance=prepare();
   if(instance.state.players.some(p=>p.motion33)){
     const {openingShift33}=await import('./ir-player.js');
     await openingShift33(renderer,openingUnits(instance));
   }
   beginLap(instance);return instance;
 })():prepare();replay.clear();engine=next;lineReview.bind(engine);activeGamepadContext='attack';gamepadControls.reset();shootoutControls.resetSpeed();if(engine.state.shootout)camera='shootout-behind';else if(cpuMatch)camera=openingCamera;else if(camera.startsWith('shootout-'))camera=openingCamera;window.hockey.engine=engine;showPanel(null);$('menu').hidden=true;$('gameHud').hidden=false;document.body.classList.add('playing');lastPhase='';lastEvent=-1;lastPortrait='';accumulator=0;physicsClock.reset();transient={};renderer.setCamera(camera);updateCameraLabel();initAudio();updateHud();}catch(error){console.error('Не удалось начать матч',error);const status=$('lineupPanel').querySelector('.lineup-status');if(status)status.textContent='Не удалось начать матч. Попробуйте снова.';if(shootoutControls.mode==='match')showPanel('lineupPanel');else safeText('loadStatus','Не удалось начать игру. Попробуйте снова.');}finally{startingMatch=false;}}
function updateCameraLabel(){$('cameraBtn').querySelector('span').textContent={ice73:'ЛЁД',nhl:'NHL',nhlNear:'NHL +',broadcast:'ТВ',close:'БЛИЗКО',top:'СВЕРХУ',bench:'СКАМЕЙКИ','shootout-behind':'ЗА ИГРОКОМ','shootout-side':'СБОКУ ВОРОТ','shootout-player':'ИГРОК КРУПНО','shootout-goal':'ВОРОТА КРУПНО'}[camera]||'NHL';}
function initAudio(){gameAudio.setMuted(muted);gameAudio.setPlaying(!!engine&&engine.state.phase==='playing'&&!engine.state.paused);gameAudio.unlock();}
function sound(type){gameAudio.play(type);}
function toggleSound(){muted=!muted;gameAudio.setMuted(muted);for(const id of ['soundBtn','matchSoundBtn']){const b=$(id);b.style.color=muted?'':'#ef6854';b.title=muted?'Включить звук':'Выключить звук';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!muted));}initAudio();}
function syncOrientation(blocked){orientationBlocked=blocked;engine?.setPaused(!!panel||blocked);if(blocked){keys.clear();transient={};}accumulator=0;}
function notify(text,seconds=2.2){$('toast').textContent=text;$('toast').hidden=false;toastUntil=performance.now()+seconds*1000;}
function input(){let mx=((keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)),mz=((keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0)),sprint=touchSprint||keys.has('ShiftLeft')||keys.has('ShiftRight'),shot=touchShot||keys.has('Space'),aimZ=((keys.has('KeyC')?1:0)-(keys.has('KeyZ')?1:0));
 if(touchMove.x||touchMove.z){mx=touchMove.x;mz=touchMove.z;}
 const apiStart=performance.now();let pads=[];try{pads=navigator.getGamepads?.()||[];}catch{}const apiEnd=performance.now();
 const {held:skipHeld,pressed:skipPressed}=readGamepadPresentationSkip(pads,presentationPadHeld);presentationPadHeld=skipHeld;
 if(skipPressed&&!panel&&!orientationBlocked&&!document.hidden&&skipPresentation())return {};
 const gamepadEnabled=canReadGamepad({engine,panel,orientationBlocked,hidden:document.hidden})&&!lineReview.active&&!replay.active&&!engine?.state.goalCelebration?.active;
 activeGamepadContext=gamepadContext(engine?.state,activeGamepadContext);updateGamepadHint();
 const g=gamepadControls.read(pads,{enabled:gamepadEnabled,shootout:!!engine?.state.shootout,shotMode:gamepadShotMode(),context:activeGamepadContext});const mapEnd=performance.now();
 gamepadProbe.sample(g,mapEnd,apiEnd-apiStart,mapEnd-apiEnd,gamepadEnabled&&!replay.active);gamepadDiagnostics?.update(pads,gamepadProbe,mapEnd);
 const status=g.connected?(g.supported?'Геймпад подключён · кнопки можно назначить в настройках':'Геймпад найден · нужна стандартная раскладка Xbox / PlayStation'):'Геймпад: подключи и нажми любую кнопку';
 if(status!==gamepadStatus){gamepadStatus=status;document.body.classList.toggle('gamepad-connected',g.supported);safeText('gamepadStatus',status);if(g.supported)notify(status);}
 if(g.pausePressed&&engine&&(!panel||panel==='pausePanel'))pause();
 if(g.cameraPressed&&engine&&!panel)$('cameraBtn').click();
 if(engine?.state.shootout?.targetPractice&&!panel&&!orientationBlocked&&!replay.active&&!engine.state.paused){const p=engine.state.shootout,dir=engine.state.attack[engine.state.playerTeam];if(p.phase==='active')stepTargetAim(p,g,dir);}
 if(g.retryPressed){shootoutControls.restart();gamepadControls.reset();g.shootHeld=g.shootReleased=false;g.cancelShot=true;}if(g.slowPressed)shootoutControls.toggleSlow();
 if(g.moveX||g.moveZ){mx=g.moveX;mz=g.moveZ;}sprint||=g.sprint;
 if(g.cancelShot&&!shot&&engine){engine.cancelAction?.(engine.state.controlledId);engine.requireShotRelease=true;}
 shot||=g.shootHeld;aimZ=g.aimZ||aimZ;
 for(const key of ['passPressed','dekePressed','checkPressed','bodyCheckPressed','switchPressed','shootReleased'])if(g[key])transient[key]=true;
 if((camera==='nhl'||camera==='nhlNear'||camera==='ice73'||camera==='shootout-behind')&&engine){const dir=engine.state.attack[engine.state.playerTeam],sx=mx;mx=-mz*dir;mz=sx*dir;aimZ*=dir;}
 if(engine&&(g.moveX||g.moveZ)){const movement=cameraRelativeStick(g.moveX,g.moveZ,renderer.camera.quaternion);mx=movement.x;mz=movement.z;}
 if((g.passPressed||engine?.state.goaliePossession&&transient.passPressed)&&!Object.hasOwn(transient,'passAimX')){transient.passAimX=mx;transient.passAimZ=mz;}
 return{moveX:mx,moveZ:mz,sprint,checkHeld:g.checkHeld||keys.has("KeyR")||(keys.has("KeyF")&&!keys.has("ShiftLeft")&&!keys.has("ShiftRight")),shootHeld:shot,aimZ,targetAimX:aimZ,targetAimY:(keys.has('KeyQ')?1:0)-(keys.has('KeyE')?1:0),...transient};}
function updateHud(){if(!engine)return;const s=engine.state;document.querySelector('.player-hud').style.display=s.cpuMatch||s.warmup?'none':'';document.body.dataset.phase=s.phase;gameAudio.setPlaying((s.phase==='playing'||!!s.warmup)&&!s.paused);for(const t of ['RUS','CAN']){safeText('score'+t,s.score[t]);safeText('shots'+t,s.shots[t]);}safeText('clock',clock(s.timeLeft*engine.clockScale));safeText('period',s.period>3?`${s.period-3}-Й ОВЕРТАЙМ`:`${s.period}-Й ПЕРИОД`);const count=t=>s.players.filter(p=>p.team===t&&!p.goalie).length;safeText('advantage',`${count('RUS')} НА ${count('CAN')}`);
 const p=activeHudPlayer(s);if(p){safeText('activeNumber',p.number);safeText('activeName',playerHudName(p));safeText('activeTeam',`${TEAMS[p.team].name.toUpperCase()} · ${p.position} · ЗВЕНО ${s.lines?.[p.team]||1}`);if(lastPortrait!==p.id){lastPortrait=p.id;attachPhoto74($('activePortrait'),p);}$('staminaFill').style.width=`${Math.round(p.stamina*100)}%`;safeText('possession',p.goalie&&s.goaliePossession?.playerId===p.id?`ПАС X · НАКРЫТЬ F · ${s.goaliePossession.remaining.toFixed(1)} С`:s.puck.owner===p.id?'С ШАЙБОЙ':s.delayedOffside===s.playerTeam?'ВЫЙДИТЕ ИЗ ЗОНЫ':'БЕЗ ШАЙБЫ');const pokeButton=document.querySelector('[data-action=check]');const actionText=ui(p.goalie&&s.puck.owner===p.id?'НАКРЫТЬ':'ОТБОР');if(pokeButton.textContent!==actionText)pokeButton.textContent=actionText;}else{safeText('activeNumber','—');safeText('activeName','ИГРОК');safeText('activeTeam','');safeText('possession','');$('activePortrait').removeAttribute('src');lastPortrait='';}
 shootoutControls?.update(s);if(s.shootout){safeText('period',`ПОПЫТКА ${s.shootout.attempt}`);safeText('advantage',s.shootout.targetPractice?'МИШЕНИ':'БУЛЛИТЫ · 1 × 1');}
 const power=s.shotPower||0,feedback=s.shotFeedback,charging=power>.01,targets=!!s.shootout?.targetPractice;$('shotMeter').hidden=!targets&&!charging&&!feedback;$('shotFill').style.left=`${Math.min(100,power*100)}%`;$('shotFill').hidden=!charging&&!targets;$('shotTrack').setAttribute('aria-valuenow',String(Math.round(power*100)));$('shotTrack').style.setProperty('--green-start',`${(s.shotWindow?.min??.58)*100}%`);$('shotTrack').style.setProperty('--green-end',`${(s.shotWindow?.max??.76)*100}%`);safeText('shotPercent',charging?`${Math.round(power*100)}%`:'');const shotFeedbackLabels={good:'ЗЕЛЁНЫЙ · ТОЧНЫЙ БРОСОК',over:'ПЕРЕДЕРЖАЛ · ВОЗМОЖЕН ПРОМАХ',early:'РАНО · ТОЧНОСТЬ НИЖЕ',near:'ПОЧТИ · ТОЧНОСТЬ НИЖЕ',quick:'БЫСТРЫЙ КИСТЕВОЙ'};safeText('shotLabel',charging?(s.shotWindow?.hot?'ЛЮБИМАЯ ЗОНА · ОТПУСТИ В ЗЕЛЁНОЙ':'ОТПУСТИ В ЗЕЛЁНОЙ ЗОНЕ'):shotFeedbackLabels[feedback?.grade]||(targets?'ЗАРЯДИ БРОСОК · ОТПУСТИ В ЗЕЛЁНОЙ':''));$('shotMeter').dataset.grade=charging?'charging':feedback?.grade||'';safeText('attackHint',s.attack[s.playerTeam]>0?'АТАКА →':'← АТАКА');
 $('penalties').replaceChildren(...(s.penalties||[]).map(p=>{const el=document.createElement('div');el.className='penalty';el.textContent=`${p.team} · ${p.name?.split(' ').pop()||'Удаление'} · ${p.waiting?'ОЖИДАНИЕ':clock(p.remaining)}`;return el;}));
 if(s.event&&s.event.id!==lastEvent){lastEvent=s.event.id;if(s.event.type==='goal'&&!s.shootout)replay.onGoal(s);if(!['goal','faceoff','shot','pass','shootout-ready'].includes(s.event.type)&&(s.shootout||!['save','post','shot-block','freeze','icing','offside','linechange','play','hit','poke'].includes(s.event.type)))notify(s.event.text,s.event.type==='freeze'?1.5:2.4);}
 const hold=s.goaliePossession;
 if(hold&&s.phase==='playing'&&!s.shootout){
  const manual=!s.cpuMatch&&hold.team===s.playerTeam;
  const hint=manual?(document.body.classList.contains('mobile-input')?'ПАС  /  НАКРЫТЬ':controlMode==='keyboard'?'X — ПАС   ·   F — НАКРЫТЬ':'ПАС  /  НАКРЫТЬ'):'ШАЙБА У ВРАТАРЯ';
  notify(hold.passing?'ПЕРЕДАЧА':hint+'   ·   '+(Math.ceil(hold.remaining*10)/10).toFixed(1)+' с',.16);
 }
 if(s.phase!==lastPhase){lastPhase=s.phase;$('eventBanner').hidden=['playing','finished','goalieStop','warmup','penaltyStop'].includes(s.phase);if(s.phase==='faceoff'){safeText('eventKicker','ВБРАСЫВАНИЕ');safeText('eventText',s.period>3?'ОВЕРТАЙМ':'НАЧИНАЕМ ИГРУ');safeText('eventSub',s.event?.text||'ПРИГОТОВЬТЕСЬ');}else if(s.phase==='goal'){safeText('eventKicker',TEAMS[s.event.team]?.name.toUpperCase()||'');safeText('eventText','ГОООЛ!');safeText('eventSub',s.event?.text||'');}else if(s.phase==='intermission'){safeText('eventKicker','ПЕРЕРЫВ');safeText('eventText',s.period===3?'ДАЛЬШЕ — ОВЕРТАЙМ':'СМЕНА СТОРОН');safeText('eventSub',`${s.score.RUS} : ${s.score.CAN}`);}else if(s.phase==='finished'){safeText('endTitle',s.winner===s.playerTeam?'Ваша победа.':'Матч завершён.');safeText('endScore',`${s.score.RUS} : ${s.score.CAN}`);safeText('endStats',`${TEAMS[s.winner]?.name||'Матч'} побеждает. Броски: ${s.shots.RUS} — ${s.shots.CAN}. Силовые приёмы: ${s.hits?.RUS||0} — ${s.hits?.CAN||0}.`);showPanel('endPanel');}}updateFaceoffBanner(s);drawRadar(s);}
function drawRadar(s){const c=$('radar'),ctx=c.getContext('2d'),w=c.width,h=c.height;ctx.clearRect(0,0,w,h);ctx.strokeStyle='#99b5c766';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(2,2,w-4,h-4,18);ctx.stroke();const px=x=>4+(x+30)/60*(w-8),pz=z=>4+(z+13)/26*(h-8);for(const x of [-RINK.blueLineX,0,RINK.blueLineX]){ctx.beginPath();ctx.moveTo(px(x),3);ctx.lineTo(px(x),h-3);ctx.strokeStyle=x===0?'#c35a6b55':'#5f91b955';ctx.stroke();}for(const p of s.players){ctx.fillStyle=p.team==='RUS'?'#ef5b62':'#edf2f4';ctx.beginPath();ctx.arc(px(p.x),pz(p.z),p.goalie?2.8:2.2,0,Math.PI*2);ctx.fill();if(p.id===s.controlledId){ctx.strokeStyle='#e8c788';ctx.beginPath();ctx.arc(px(p.x),pz(p.z),4.8,0,Math.PI*2);ctx.stroke();}}ctx.fillStyle='#e9d09b';ctx.beginPath();ctx.arc(px(s.puck.x),pz(s.puck.z),2,0,Math.PI*2);ctx.fill();}
function roster(){const content=$('rosterContent');for(const team of ['RUS','CAN']){const h=document.createElement('h3');h.className='roster-team-title';h.textContent=`${TEAMS[team].name} / ${TEAMS[team].players.length}`;content.append(h);const grid=document.createElement('div');grid.className='roster-grid';for(const p of TEAMS[team].players){const card=document.createElement('div');card.className='roster-player';const img=document.createElement('img');attachPhoto74(img,p);img.loading='lazy';const n=document.createElement('span');n.className='roster-number';n.textContent=p.number;const name=document.createElement('strong');name.textContent=p.name;const pos=document.createElement('small');pos.textContent=p.position==='G'?'ВРАТАРЬ':p.position==='D'?(p.line?`ЗАЩИТА · ПАРА ${p.line}`:'ЗАЩИТА'):(p.line?`НАПАДЕНИЕ · ЗВЕНО ${p.line}`:'НАПАДЕНИЕ');card.append(n,img,name,pos);grid.append(card);}content.append(grid);}for(const s of SOURCES){const li=document.createElement('li'),a=document.createElement('a');a.textContent=s.title;a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);$('sourcesList').append(li);}}
function bind(){gamepadControls.setSettings(readGamepadSettings(kitStorage()));const css=document.createElement('link');css.rel='stylesheet';css.href='./gamepad-diagnostics.css';document.head.append(css);gamepadDiagnostics=createGamepadDiagnostics({root:$('modalRoot'),controls:gamepadControls,storage:kitStorage(),onClose:closePanel,getShotMode:gamepadShotMode,getContext:()=>engine?activeGamepadContext:null});for(const id of ['controlMode','controlModePause']){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Настройки геймпада';b.dataset.gamepadSettings='';b.onclick=openGamepadSettings;$(id).parentElement.insertAdjacentElement('afterend',b);}const settingsHelp=document.createElement('button');settingsHelp.type='button';settingsHelp.className='secondary';settingsHelp.textContent='Настройки геймпада';settingsHelp.dataset.gamepadSettings='';settingsHelp.onclick=openGamepadSettings;$('helpBack').before(settingsHelp);setControlMode(controlMode);for(const id of ['controlMode','controlModePause'])$(id).onchange=e=>setControlMode(e.target.value);$('quality').onchange=()=>renderer.setQuality($('quality').value);document.querySelectorAll('[data-team]').forEach(btn=>btn.onclick=()=>{selectedTeam=btn.dataset.team;shootoutControls.refreshPlayers();document.querySelectorAll('[data-team]').forEach(b=>{b.classList.toggle('selected',b===btn);b.setAttribute('aria-pressed',String(b===btn));});});
 $('skipLap').onclick=()=>skipPresentation('lap');$('skipReplay').onclick=()=>skipPresentation('replay');$('skipCelebration').onclick=()=>skipPresentation('celebration');$('startBtn').onclick=chooseLineup;$('rematchBtn').onclick=chooseLineup;$('restartBtn').onclick=chooseLineup;$('resumeBtn').onclick=()=>showPanel(null);$('exitBtn').onclick=menu;$('endExit').onclick=menu;$('pauseBtn').onclick=pause;$('helpTab').onclick=help;$('pauseHelp').onclick=help;$('helpBack').onclick=closePanel;$('rosterTab').onclick=()=>showPanel('rosterPanel');$('matchTab').onclick=()=>{if(!preparingPlayers)showPanel(null);};document.querySelector('.brand').onclick=e=>{e.preventDefault();if(engine)pause();};document.querySelectorAll('.close-panel').forEach(b=>b.onclick=closePanel);
 $('soundBtn').onclick=toggleSound;$('matchSoundBtn').onclick=toggleSound;$('fullBtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>notify('Полный экран недоступен'));};$('cameraBtn').onclick=()=>{const choices=engine?.state.shootout?['shootout-behind','shootout-side','shootout-player','shootout-goal','top']:['ice73','nhl','nhlNear','broadcast','close','top','bench'];camera=choices[(choices.indexOf(camera)+1)%choices.length];renderer.setCamera(camera);updateCameraLabel();};
 window.addEventListener('keydown',e=>{if(['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName))return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)&&engine&&!panel)e.preventDefault();if(e.repeat)return;if(!panel&&!orientationBlocked&&['Space','Escape','Enter'].includes(e.code)&&skipPresentation()){e.preventDefault();return;}if(replay.active||lineReview.active)return;if(e.code==='Escape'||e.code==='KeyP'){if(panel)closePanel();else pause();return;}if(panel||orientationBlocked||!engine)return;if(engine.state.shootout?.targetPractice&&/^Digit[1-6]$/.test(e.code)){const id=Number(e.code.slice(-1))-1,p=engine.state.shootout;if(!p.targetsHit.includes(id)){p.selectedTarget=id;updateHud();}return;}if(engine.state.shootout&&e.code==='KeyR'){shootoutControls.restart();return;}if(engine.state.shootout&&e.code==='KeyV'){shootoutControls.toggleSlow();return;}keys.add(e.code);if(e.code==='KeyR'&&!e.repeat)transient.checkPressed=true;if(e.code==='KeyX')transient.passPressed=true;if(e.code==='KeyG')transient.dekePressed=true;if(e.code==='KeyE')transient.switchPressed=true;if(e.code==='KeyF')transient[e.shiftKey?'bodyCheckPressed':'checkPressed']=true;});window.addEventListener('keyup',e=>{if(e.code==='Space'&&keys.has('Space'))transient.shootReleased=true;keys.delete(e.code);});window.addEventListener('blur',()=>{keys.clear();touchShot=false;if(engine&&!panel)pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&engine&&!panel)pause();});
 mobileControls=installMobileControls({move:(x,z)=>touchMove={x,z},shoot:held=>touchShot=held,sprint:held=>touchSprint=held,release:()=>{if(engine&&!panel&&!orientationBlocked)transient.shootReleased=true;},cancel:()=>{if(engine){engine.cancelAction?.(engine.state.controlledId);engine.requireShotRelease=true;}transient.shootReleased=false;},action:name=>{if(engine&&!panel&&!orientationBlocked)transient[{switch:'switchPressed',pass:'passPressed',check:'checkPressed',body:'bodyCheckPressed'}[name]]=true;},orientation:syncOrientation,unlock:initAudio});
 window.addEventListener('resize',()=>renderer.resize());
 document.addEventListener('pointerdown',initAudio,{passive:true});document.addEventListener('keydown',initAudio,{passive:true});
 document.addEventListener('click',e=>{if(!engine&&e.target.closest?.('button'))sound('menu');});
}
function frame(now){const updateStart=performance.now();updateDiagnostics(renderer,physicsClock);
 const rawDt=Math.max(0,(now-last)/1000),dt=Math.min(rawDt,.08);last=now;
 if(iceBreak?.active){
  iceBreak.frame(rawDt);requestAnimationFrame(frame);return;
 }
 const i=input(),canAdvance=!!engine&&!panel&&!orientationBlocked,timeScale=engine?.state.cpuMatch&&$('watchRate33')?Number($('watchRate33').value):shootoutControls?.timeScale||1;
 if(canAdvance&&!replay.active&&!lineReview.active){
  const n=physicsClock.advance(rawDt*timeScale,(step)=>{if(lineReview.active)return;gamepadProbe.physicsBegin(performance.now());engine.update(step,i);telecast.observe(engine);lineReview.observe();
    // A render frame can include multiple ticks and a complete deflection.
    if(!engine.state.warmup&&!lineReview.active)replay.capture(engine.state,step);
    gamepadProbe.physicsEnd(performance.now());i.passPressed=i.dekePressed=i.checkPressed=i.bodyCheckPressed=i.switchPressed=i.shootReleased=false;});
  if(n)transient={};
  uiAccumulator+=dt;if(uiAccumulator>.08){uiAccumulator=0;updateHud();}
 }else{accumulator=0;physicsClock.accumulator=0;transient={};}
 const simulationDone=performance.now(),view=lineReview.update(canAdvance?dt:0)||replay.update(canAdvance?dt:0);
 lineReview.draw(view,!!panel||orientationBlocked);
 document.body.classList.toggle('line-check63',!!view.line);
 gameAudio.frame(engine?.state,renderer.camera,dt);
 // Let TV play the engine's 3.5 s interval with a scorecard. Human
 // matches keep the existing interactive ice-resurfacing intermission.
 if(canAdvance&&!view.active&&engine.state.phase==='intermission'&&!tv){
  telecast.reset();
  keys.clear();mobileControls?.clear();transient={};physicsClock.reset();
  iceBreak.open(engine);requestAnimationFrame(frame);return;
 }
 document.body.classList.toggle('replaying',view.active);$('replayHud').hidden=!view.active;$('celebrationHud').hidden=!engine?.state.goalCelebration?.active||view.active||!!panel||orientationBlocked;
 const renderStart=performance.now(),inspectionCamera=playerCloseup?.camera();
 const s=engine?.state;
 $('lapHud').hidden=!s?.warmup||!!panel||orientationBlocked;
 // Fade only at the end of the skate-off. Do not mask the actual whistle.
 const fade=s?.phase==='penaltyStop'?Math.max(0,...s.penaltyTransit.map(t=>t.duration-t.elapsed))/.26:
   s?.phase==='faceoff'&&s.faceoff.afterPenalty?s.faceoff.elapsed/.31:1;
 $('rink').style.opacity=fade<1&&!view.active&&!inspectionCamera?String(.05+.95*fade):'';
 if(inspectionCamera){
  renderer.render(engine.state,0,{camera:inspectionCamera});
 }else if(view.active){
  safeText('replayLabel',view.label);$('replayProgress').style.width=`${view.progress*100}%`;
  renderer.render(view.state,canAdvance?dt*view.playbackRate:0,{camera:view.camera,iceRefreshDt:panel==='pausePanel'?dt:0});
 }else if(engine)renderer.render(engine.state,engine?.state.paused?0:dt*timeScale,{camera:goalCelebrationCamera(engine?.state),iceRefreshDt:panel==='pausePanel'?dt:0});gamepadProbe.renderEnd(renderStart,performance.now());
 iceHud(renderer,s,!!panel||orientationBlocked||!!inspectionCamera||view.active);
 telecast.draw(s,canAdvance?dt:0,view,(s?.timeLeft||0)*(engine?.clockScale||1),(!!panel&&!(tv&&panel==='endPanel'))||orientationBlocked||!!inspectionCamera);
 tv?.frame(s,now,telecast.screen);
 try{goalieAnalysis?.update(dt);}catch(error){console.error('Анализ вратаря отключён:',error);goalieAnalysis?.disable(error);}
 if(renderer.performanceStages)renderer.performanceStages.simulationAndHudMs=simulationDone-updateStart;
 if(toastUntil&&now>toastUntil){$('toast').hidden=true;toastUntil=0;}requestAnimationFrame(frame);
}
async function boot(){
 try{
  const [d,v,s]=await Promise.all([import('./data.js'),import('./renderer.js'),import('./engine.js')]);
  TEAMS=d.TEAMS;SOURCES=d.SOURCES;Engine=s.HockeyEngine;
  if(new URLSearchParams(location.search).get('resurface')==='1'){
   const map=v.iceTexture();
   iceBreak=createIceBreak({ice:map.image,audio:gameAudio,toggle:toggleSound,onReturn:()=>{
    const url=new URL(location.href);url.searchParams.delete('resurface');location.replace(url.href);
   }});
   iceBreak.open();let prev=performance.now();
   const tick=now=>{iceBreak.frame(Math.max(0,(now-prev)/1000));prev=now;if(iceBreak.active)requestAnimationFrame(tick);};
   requestAnimationFrame(tick);return;
  }
  shootoutControls=createShootoutControls({teams:TEAMS,getTeam:()=>selectedTeam,getEngine:()=>engine,onRestart:()=>{replay.clear();physicsClock.reset();keys.clear();mobileControls?.clear();transient={};lastEvent=-1;updateHud();},onSpeedChange:()=>physicsClock.reset()});
  lineupPicker=createMatchLineupPicker($('lineupPanel'),{teams:TEAMS,onStart:start,onBack:closePanel});
  applyMatchKits({skaterMeshes:new Map()},TEAMS);
  renderer=new v.HockeyRenderer($('rink'),TEAMS);renderer.gameplayOptimizations=true;renderer.fast120=new URLSearchParams(location.search).get('perf')==='120';const requestedQuality=new URLSearchParams(location.search).get('quality');renderer.setQuality(['high','medium','low'].includes(requestedQuality)?requestedQuality:renderer.r34?'medium':'low');$('quality').value=renderer.quality;
  iceBreak=createIceBreak({ice:renderer.materials.ice.map.image,tracks:renderer.iceTracks,audio:gameAudio,toggle:toggleSound,onReturn:()=>{
   keys.clear();mobileControls?.clear();transient={};physicsClock.reset();gamepadControls.reset();updateHud();
  }});
  const trackLabel=document.createElement('label');trackLabel.className='settings-row';trackLabel.textContent='Следы коньков (средняя / высокая графика)';const trackToggle=document.createElement('input');trackToggle.type='checkbox';trackToggle.checked=true;trackToggle.setAttribute('aria-label','Следы коньков');trackToggle.onchange=()=>renderer.setIceTracksEnabled(trackToggle.checked);trackLabel.append(trackToggle);$('quality').parentElement.insertAdjacentElement('afterend',trackLabel);
  $('rusHero').src=TEAMS.RUS.players[0].portrait;$('canHero').src=TEAMS.CAN.players[0].portrait;
  roster();bind();goalieAnalysis=createGoalieAnalysisPanel({getEngine:()=>engine});playerCloseup=createPlayerCloseupUI(renderer,{getState:()=>engine?.state,showPanel});window.hockey={renderer,lineReview,engine:null,start:chooseLineup,menu,updateHud,TEAMS,replay,audio:gameAudio,closeup:playerCloseup};
  if(new URLSearchParams(location.search).get('settings')==='gamepad')openGamepadSettings();
  $('loadStatus').innerHTML='<span class="live-dot"></span> ЗАГРУЖАЕМ ИГРОКОВ И ФОРМУ…';
  last=performance.now();requestAnimationFrame(frame);
  await renderer.modelReady;
  if(renderer.modelStatus!=='ready')throw new Error('Не удалось загрузить модели игроков. '+(renderer.modelError||''));
  renderer.prewarmReport=await prewarmMatchModels(renderer,preparationTeams(),progress=>{
    $('loadStatus').textContent=progress.phase==='upload'?'ГОТОВИМ ГРАФИКУ…':`${PUBLIC_SHOOTOUT?'ГОТОВИМ НАПАДАЮЩЕГО И ВРАТАРЯ':'ГОТОВИМ СОСТАВЫ И СМЕНЫ'} · ${progress.completed}/${progress.total}`;
  },{deferPasses:!PUBLIC_SHOOTOUT});
  const {prepareMatchSkaters}=await import('./match-rig48.js');
  window.hockey.readyActors=prepareMatchSkaters(renderer,TEAMS);
  const actors=await window.hockey.readyActors;
  window.dispatchEvent(new CustomEvent('ice:players',{detail:actors}));
  if(!PUBLIC_SHOOTOUT){
  const benches=await createPlayerBenches(renderer,TEAMS,progress=>{$('loadStatus').textContent=`ГОТОВИМ СКАМЕЙКИ ЗАПАСНЫХ · ${progress.completed}/${progress.total}`;});
  renderer.atmosphere.setPlayerBenches(benches);
  $('loadStatus').textContent='ГОТОВИМ ЛЁД И ОТРАЖЕНИЯ…';
  renderer.matchPasses=await warmMatchPasses(renderer,benches.group);
  }
  $('loadStatus').innerHTML='<span class="live-dot"></span> МАТЧ ГОТОВ';
  $('startBtn').disabled=false;$('startBtn').innerHTML='<span>НАЧАТЬ МАТЧ</span><span>↗</span>';
  if(document.documentElement.lang==='en')$('matchCpuSeed').placeholder='Random';
  shootoutControls.setReady();
  const launchParams=new URLSearchParams(location.search);
  if(launchParams.get('watch')==='1'&&['r33','r34','r47'].includes(matchVersion(launchParams))&&shootoutControls.mode==='match'&&!launchParams.has('settings')){
    const {applyMatchLineups,initialLineup}=await import('./match-lineup.js');
    $('matchCpuAutoplay').checked=true;
    if(liveMode){
     const {liveTV}=await import('./live-tv.js');tv=liveTV(gameAudio,$('rink'));
     $('duration').value='120';await tv.ready();
    }
    camera=openingCamera;
    await start(applyMatchLineups(TEAMS,initialLineup(TEAMS)));
  }else if(launchParams.get('settings')!=='gamepad'&&launchParams.get('autostart')==='1'&&shootoutControls.mode==='targets'){await start();if(launchParams.has('inspect'))await playerCloseup.open(launchParams.get('inspect'));}
  else if(launchParams.get('play')==='1'&&launchParams.get('settings')!=='gamepad')chooseLineup();
 }catch(e){
  console.error(e);$('errorText').textContent='Не удалось подготовить арену. Проверьте, что браузер поддерживает WebGL и включено аппаратное ускорение. Подробности: '+e.message;
  // The prerecorded fallback is R34 footage; keep its actual label and paths.
  const requested=matchVersion(new URLSearchParams(location.search));
  const version=requested==='r47'?'r34':requested;
  const showFilm=!liveMode&&['r33','r34'].includes(version)&&/WebGL context/i.test(e.message);
  if(showFilm){
    const box=$('errorBox');
    box.classList.add('film33');
    box.querySelector('h2').textContent='Россия — Канада · повтор '+version.toUpperCase();
    $('errorText').textContent=version==='r34'?'Браузер не запустил WebGL. Здесь можно посмотреть эпизоды матча 5×5, отрисованные по данным игры. Для управления нужен WebGL.':'В этом браузере недоступен WebGL. Ниже — запись двух эпизодов из симуляции матча с замедлением в три раза. Для управления игроками нужен WebGL.';
    const video=document.createElement('video');
    const suffix=version==='r34'&&document.documentElement.lang==='en'?'-en':'';
    video.src='./assets/'+version+'/replay'+suffix+'.mp4';video.poster='./assets/'+version+'/cover'+suffix+'.jpg';
    video.controls=true;video.playsInline=true;video.muted=true;video.loop=true;
    video.setAttribute('aria-label',version==='r34'?'R34. Россия — Канада, эпизоды матча 5 на 5':'R33. Передача, бросок, ловушка и сейв щитками');
    $('errorText').after(video);
    box.querySelector('button').textContent='Попробовать запустить 3D-матч';
    $('loadStatus').textContent='ЗАПИСЬ · '+version.toUpperCase();
    if(new URLSearchParams(location.search).get('watch')==='1')video.play().catch(()=>{});
  }else $('loadStatus').textContent='ОШИБКА ЗАПУСКА';
  $('errorBox').hidden=false;
 }
}boot();

installGoalNetCheck({getEngine:()=>engine,setCamera:mode=>{camera=mode;renderer.setCamera(mode);updateCameraLabel();}});
function updateFaceoffBanner(s){
 $('lapHud').hidden=!s.warmup||!!panel||orientationBlocked;
 if(s.warmup)safeText('advantage','РАСКАТКА');
 $('period').classList.toggle('delayed',!!s.delayedPenalty);
 if(s.delayedPenalty)safeText('period','ОТЛОЖЕННЫЙ ШТРАФ');
 if(s.phase!=='faceoff')return;
 const waiting=!!s.penaltyTransit?.length;
 // Clear the sight line to the dropping hand on short screens as well.
 $('eventBanner').hidden=!waiting&&s.phaseTimer<.90;
 const reason={icing:'ПРОБРОС',offside:'ОФСАЙД'}[s.event?.type];
 if(reason&&!waiting){
  safeText('eventKicker','ВБРАСЫВАНИЕ');
  safeText('eventText',reason);
  safeText('eventSub',s.event.type==='icing'?'Смена звена запрещена':'В нейтральной зоне');
  return;
 }
 safeText('eventKicker',waiting?'УДАЛЕНИЕ':'ВБРАСЫВАНИЕ');
 safeText('eventText',waiting?'ЖДЁМ ШТРАФНИКА':s.period>3?'ОВЕРТАЙМ':'НАЧИНАЕМ ИГРУ');
 safeText('eventSub',waiting?'Игрок занимает место на скамейке штрафников · время остановлено':s.event?.text||'ПРИГОТОВЬТЕСЬ');
}


const irChoice=document.querySelector('#irModels');
if(irChoice){
 const url=new URL(location.href);
 irChoice.value=matchVersion(url.searchParams);
 if(['r33','r34','r47'].includes(irChoice.value)&&url.searchParams.get('watch')==='1')$('matchCpuAutoplay').checked=true;
 irChoice.onchange=()=>{url.searchParams.set('models',irChoice.value);url.searchParams.set('era','2026');url.searchParams.set('autostart','1');url.searchParams.delete('watch');location.assign(url);};
}
