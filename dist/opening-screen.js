import {attachPlayers} from './opening-players.js';

const splash=document.getElementById('openingScreen');
const menu=document.getElementById('menu');
const byId=id=>document.getElementById(id);
const heading=byId('modeHeading'),modeSelect=byId('gameMode');
const extras=byId('extraModes');
const art=splash.querySelector('.opening-art');
const en=document.documentElement.lang==='en';
const launch=document.createElement('div');
launch.className='opening-actions';
launch.setAttribute('translate','no');
launch.innerHTML=`
 <h1 class="opening-mark" aria-label="ICE RIVAL">
  <svg viewBox="0 0 400 226" role="img" aria-label="ICE RIVAL">
   <defs><linearGradient id="ice-ink" x2="0" y2="1">
    <stop stop-color="#304863"/><stop offset=".46" stop-color="#0e2339"/><stop offset="1" stop-color="#142943"/>
   </linearGradient></defs>
   <g transform="translate(42,5) skewX(-11)" fill="url(#ice-ink)" fill-rule="evenodd">
    <path d="M61 0H95V95H61Z M116 0H173L184 11V36H153V24H134V71H153V58H184V84L173 95H116L104 83V12Z M193 0H265V23H224V36H257V58H224V72H265V95H193Z"/>
    <path d="M0 103H73L84 114V162L72 173L85 208H53L41 176H32V208H0ZM32 128V152H53V128Z M93 103H126V208H93Z M131 103H165L177 175L189 103H221L198 208H155Z M210 208L235 103H281L305 208H272L269 191H245L242 208ZM249 168H265L257 124Z M307 103H340V182H380V208H307Z"/>
    <path fill="#d71938" d="M0 63H51V94H0Z M275 63H355L361 94H275Z"/>
   </g>
  </svg>
 </h1>`;
for(const [id,title] of [
 ['openMatch',en?'Match 5×5':'Матч 5×5'],
 ['openTraining',en?'Training':'Тренировка'],
 ['openTeams',en?'Teams':'Команды'],
 ['openSettings',en?'Settings':'Настройки']
]){
 const button=byId(id);button.textContent=title;
 button.setAttribute('aria-label',title);
 if(id!=='openSettings')launch.append(button);
}
art.append(launch);
for(const [key,team,name,number] of [
 ['can',en?'Canada':'Канада',en?'McDavid':'Макдэвид','97'],
 ['rus',en?'Russia':'Россия',en?'Ovechkin':'Овечкин','8']
]){
 const label=art.querySelector('.'+key+'-title');
 if(!label)continue;
 label.setAttribute('translate','no');
 label.innerHTML='<span>'+team+'</span><b>'+name+' <em>№ '+number+'</em></b>';
 const flag=document.querySelector('.team-card .nation.'+key);
 if(flag)label.firstElementChild.prepend(flag.cloneNode(true));
}
const hints=art.querySelector('.open-hints');
if(hints)hints.innerHTML='<kbd>Enter</kbd> / <kbd>A</kbd> '+(en?'Select':'Выбрать')+' &nbsp; <kbd>Esc</kbd> / <kbd>B</kbd> '+(en?'Back':'Назад');
const rink=document.createElement('div');
rink.className='opening-rink';rink.setAttribute('aria-hidden','true');
rink.innerHTML='<i></i><i></i><strong>97</strong><strong>8</strong>';
art.prepend(rink);
attachPlayers(art,menu.querySelector('.menu-shade'));
function modeTitle(){
 const en=document.documentElement.lang==='en';
 const titles=en?{match:'Match 5×5',shootout:'Shootout',targets:'Targets'}:{match:'Матч 5×5',shootout:'Буллиты',targets:'Мишени'};
 heading.textContent=titles[modeSelect.value]||titles.match;
}
modeTitle();
modeSelect.addEventListener('change',modeTitle);
document.querySelector('.brand').addEventListener('click',event=>{
 if(!menu.hidden){event.preventDefault();byId('backOpening').click()}
});
if(extras)document.addEventListener('click',e=>{if(!extras.contains(e.target))extras.open=false});
document.addEventListener('keydown',e=>{
 if(menu.hidden||!byId('modalRoot').hidden||document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&!splash.hidden)return;
 if(e.key==='Escape'){
  if(extras?.open)extras.open=false;else byId('backOpening').click();
  e.preventDefault();e.stopPropagation();
 }
 if(e.key==='Enter'&&e.target===document.body&&!splash.hidden)byId('openMatch').click();
},true);
// Menu actions use the standard controller layout. Never consume inputs
// while a game, calibration screen, or pre-match story is running.
let held=0;
function menuInput(){
 requestAnimationFrame(menuInput);
 if(document.hidden||document.body.classList.contains('playing')||document.querySelector('dialog[open]')||!byId('gamepadDiagnosticsPanel').hidden)return;
 let gamepad;
 try{gamepad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard')}catch{return}
 if(!gamepad){held=0;return}
 const buttons=gamepad.buttons,axis=gamepad.axes;
 const pressed=[buttons[0]?.pressed,buttons[1]?.pressed,buttons[12]?.pressed||axis[1]<-.65,buttons[13]?.pressed||axis[1]>.65,
   buttons[14]?.pressed||axis[0]<-.65,buttons[15]?.pressed||axis[0]>.65];
 const mask=pressed.reduce((m,v,i)=>m|(v?1<<i:0),0);
 const edge=mask&~held;held=mask;
 if(!edge)return;
 const modal=!byId('modalRoot').hidden;
 const scope=modal?byId('modalRoot'):!splash.hidden?splash:menu;
 const items=[...scope.querySelectorAll('button:not(:disabled),a[href],select:not(:disabled),input[type=checkbox],input[type=radio],summary')].filter(el=>el.getClientRects().length);
 if(scope===splash){
  const order=['openMatch','openTraining','openTeams','openSettings','watch-live','locale'];
  const rank=el=>order.indexOf(el.id||el.classList[0]);
  items.sort((a,b)=>rank(a)-rank(b));
 }
 if(!items.length)return;
 const index=items.indexOf(document.activeElement),current=items[Math.max(index,0)];
 if(edge&2){
   if(modal){window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}))}
   else if(extras?.open)extras.open=false;
   else if(scope===menu)byId('backOpening').click();
 }else if(current.tagName==='SELECT'&&edge&49){
   const n=current.options.length;
   current.selectedIndex=(current.selectedIndex+(edge&16?-1:1)+n)%n;
   current.dispatchEvent(new Event('change',{bubbles:true}));
 }else if(edge&1)current.click();
 else items[(Math.max(index,0)+(edge&20?-1:1)+items.length)%items.length].focus();
}
requestAnimationFrame(menuInput);
const chooseMode=(mode)=>{const select=document.getElementById('gameMode');select.value=mode;select.dispatchEvent(new Event('change',{bubbles:true}));splash.hidden=true;document.body.classList.remove('opening');menu.scrollTop=0;};
document.getElementById('openMatch').addEventListener('click',()=>chooseMode('match'));
document.getElementById('openTraining').addEventListener('click',()=>{
 const school=new URL('./academy.html',location.href);
 school.search=new URLSearchParams({assets:'free',era:'2026',models:'r47',lang:en?'en':'ru'});
 location.assign(school);
});
document.getElementById('openTeams').addEventListener('click',()=>document.getElementById('rosterTab').click());
document.getElementById('openSettings').addEventListener('click',()=>document.getElementById('helpTab').click());
document.getElementById('backOpening').addEventListener('click',()=>{splash.hidden=false;document.body.classList.add('opening');});
new MutationObserver(()=>{if(menu.hidden){splash.hidden=true;document.body.classList.remove('opening');}else if(!document.body.classList.contains('playing')){splash.hidden=false;document.body.classList.add('opening');}}).observe(menu,{attributes:true,attributeFilter:['hidden']});

const params=new URLSearchParams(location.search);if(params.get('watch')==='1'||params.has('settings')||params.get('autostart')==='1'||params.get('play')==='1'){splash.hidden=true;document.body.classList.remove('opening');}
if(params.get('training')==='1'&&['shootout','targets'].includes(params.get('mode')))chooseMode(params.get('mode'));

