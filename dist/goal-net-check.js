import {RINK} from './rink.js';

// Explicit visual regression tool, only opened with ?netTest=1. The button
// launches a real puck in the existing engine; no collision result is mocked.
export function installGoalNetCheck({getEngine,setCamera}){
  if(!new URLSearchParams(location.search).has('netTest'))return;
  const panel=document.createElement('aside');panel.style.cssText='position:fixed;right:22px;top:135px;z-index:45;background:#081a2eee;border:1px solid #7791a8;padding:12px;color:white;max-width:275px;font:12px Arial';
  const title=document.createElement('p');title.textContent='ПРОВЕРКА ВОРОТ · реальная физика';
  const button=document.createElement('button');button.textContent='Контрольный бросок без вратаря';button.style.cssText='padding:10px;background:#bb4538;color:white;border:1px solid #e3a09a;cursor:pointer';
  const status=document.createElement('p');status.textContent='Начните буллиты, затем нажмите кнопку.';panel.append(title,button,status);document.body.append(panel);
  let testEngine=null,held=false;
  button.onclick=()=>{
    const e=getEngine();if(!e?.state.shootout){status.textContent='Сначала начните буллиты.';return;}
    e.restartShootout();e.setShootoutAutoplay(false);e.setPaused(false);
    const s=e.state,dir=s.attack[s.playerTeam],x=dir*RINK.goalLineX,p=e.player(s.shootout.shooterId),g=e.player(s.shootout.goalieId);
    Object.assign(p,{x:x-dir*3,z:3,vx:0,vz:0,heading:dir===1?0:Math.PI});
    Object.assign(g,{x:0,z:8,vx:0,vz:0});
    Object.assign(s.puck,{owner:null,x:x-dir*2,z:.25,y:.3,vx:dir*38,vz:2,vy:1.2,goalNet:null});
    s.shootout.shotReleased=true;e.lastTouch=p.id;e.lastShooter=p.id;e.shotAge=0;
    testEngine=e;held=false;setCamera('shootout-goal');status.textContent='Контрольный бросок: 38 м/с. Вратарь отведён в сторону.';
  };
  const tick=()=>{
    const e=getEngine();
    if(testEngine===e&&e?.state.shootout?.phase==='result'&&!held){
      held=true;e.state.shootout.resultTimer=60;
      status.textContent=e.state.shootout.result==='goal'?'Гол засчитан. Шайба остаётся в сетке; результат удерживается для просмотра.':'Попытка завершена. Повторите проверку.';
    }
    requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
}
