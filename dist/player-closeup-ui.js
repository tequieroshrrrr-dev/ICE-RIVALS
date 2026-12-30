import {createPlayerCloseup} from './player-closeup.js';

// Inspection uses the live arena renderer; only its camera and headgear change.
export function createPlayerCloseupUI(renderer,{getState,showPanel}){
 const core=createPlayerCloseup(renderer,{getState}),section=document.createElement('section');
 section.id='playerCloseupPanel';section.className='panel player-closeup-panel';section.hidden=true;
 section.setAttribute('aria-label','Крупный план игрока');
 section.innerHTML=`<div class="eyebrow">НА ЛЬДУ · МАТЧ НА ПАУЗЕ</div><h2>Крупный план</h2>
 <label>Игрок<select id="closeupPlayer" aria-label="Игрок крупным планом"></select></label>
 <label>Ракурс<select id="closeupAngle" aria-label="Ракурс крупного плана"><option value="quarterLeft">Три четверти слева</option><option value="front">Спереди</option><option value="quarterRight">Три четверти справа</option><option value="profile">Профиль</option><option value="back">Сзади</option><option value="hands" disabled>Хват клюшки</option><option value="upper" disabled>Верхняя перчатка</option><option value="lower" disabled>Нижняя перчатка</option></select></label>
 <label>Расстояние<input id="closeupDistance" aria-label="Расстояние крупного плана" type="range" min=".45" max="1.1" step=".01" value=".68"></label>
 <label class="closeup-helmet"><input type="checkbox" id="closeupBare">Без шлема</label>
 <p id="closeupStatus" role="status"></p><button id="closeupBack" class="secondary">Вернуться в игру</button>`;
 document.getElementById('modalRoot').append(section);
 const button=document.createElement('button');button.id='playerCloseupBtn';button.className='secondary';button.textContent='Крупный план игрока';document.getElementById('pauseHelp').after(button);
 const style=document.createElement('style');style.textContent=`.modal-root.player-inspection{background:none;backdrop-filter:none;place-items:end start;pointer-events:none;padding:24px}.player-closeup-panel{width:270px;padding:20px;pointer-events:auto;background:#0b1727eb}.player-closeup-panel h2{font-size:26px;margin:12px 0}.player-closeup-panel label{display:grid;gap:6px;margin:12px 0;font-size:11px}.player-closeup-panel select{width:100%;padding:7px;color:#f1f5fa;background:#172c40;border:1px solid #526c84}.player-closeup-panel .closeup-helmet{display:flex;align-items:center}.player-closeup-panel p{font-size:10px;margin:8px 0}.inspecting-player #gameHud,.inspecting-player #replayHud{visibility:hidden}@media(max-width:700px){.player-closeup-panel{width:220px;padding:12px}.modal-root.player-inspection{padding:8px}.player-closeup-panel h2{font-size:22px}}`;document.head.append(style);
 const $=id=>section.querySelector('#'+id);let near=null,request=0;
 function applyGear(){
  if(!core.setHelmetVisible(!$('closeupBare').checked)){
   $('closeupBare').checked=false;
   $('closeupStatus').textContent='Снять шлем для этой модели не удалось.';
  }else $('closeupStatus').textContent='';
 }
 $('closeupBare').onchange=applyGear;
 const gripOptions=['hands','upper','lower'].map(key=>section.querySelector(`option[value="${key}"]`));
 async function selectPlayer(id){
  const token=++request;
  $('closeupStatus').textContent='Подготовка крупного плана…';
  try{
   await core.open(id);if(token!==request)return;
   applyGear();
  }catch(error){if(token===request)$('closeupStatus').textContent=error.message;}
  if(token!==request)return;
  const disabled=!core.hasGripViews;
  for(const option of gripOptions)option.disabled=disabled;
  if(disabled&&gripOptions.some(option=>option.selected))$('closeupAngle').value='front';
 }
 function close(){request++;core.close();$('closeupBare').checked=false;if(near!==null){renderer.camera.near=near;renderer.camera.updateProjectionMatrix();near=null;}}
 async function open(id){const state=getState();if(!state?.players?.length)return;const players=state.players;$('closeupPlayer').replaceChildren(...players.map(p=>new Option(`${p.number} · ${p.name}`,p.id)));const selected=players.some(p=>p.id===id)?id:state.controlledId||players[0].id;$('closeupPlayer').value=selected;if(near===null)near=renderer.camera.near;renderer.camera.near=.01;renderer.camera.updateProjectionMatrix();showPanel('playerCloseupPanel');renderer.render(state,0);await selectPlayer(selected);}
 button.onclick=()=>open();$('closeupPlayer').onchange=()=>selectPlayer($('closeupPlayer').value);$('closeupBack').onclick=()=>showPanel(null);
 return {open,close,get active(){return core.active;},get playerId(){return core.playerId;},camera(){return core.active?core.camera({angle:$('closeupAngle').value,distance:Number($('closeupDistance').value)}):null;}};
}
