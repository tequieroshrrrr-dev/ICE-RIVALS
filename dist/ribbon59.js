import {teamName} from './tv-director59.js';
// Update the two long arena LED strips only on a real change in the feed.
// Replays use the score present in that recorded frame, never a future goal.
export function arenaRibbon59(texture,s){
 const r=s?.score?.RUS||0,c=s?.score?.CAN||0,period=s?.period||1;
 const goal=s?.phase==='goal'&&(s?.goalCelebration?.team||s.event?.team);
 const team=goal||s?.warmup?.shot59?.team;
 const en=typeof document!=='undefined'&&document.documentElement?.lang==='en';
 const key=[period,r,c,goal,team,en,!!s?.warmup].join('/');
 if(texture.userData.airKey===key)return;
 texture.userData.airKey=key;
 const ctx=texture.image.getContext('2d'),w=texture.image.width,h=texture.image.height;
 const bg=team==='RUS'?'#a60927':team==='CAN'?'#dde8ed':'#0a1831';
 const fg=team==='CAN'?'#071829':'#edf7ff';
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 ctx.font='italic 900 60px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 const score='RUS   '+r+'  –  '+c+'   CAN';
 const words=goal?[(en?'GOAL':'ГОЛ')+'   /   '+teamName(team,en),score]:
  team?[teamName(team,en),'ICE RIVAL']:s?.warmup?['ICE RIVAL','RUS   ×   CAN']:[score,'ICE RIVAL'];
 for(let i=0;i<6;i++){
  const step=w/6,x=i*step;
  ctx.fillStyle=fg;ctx.fillText(words[i%2],x+step/2,h*.51,step-52);
  for(let j=0;j<2;j++){
   ctx.fillStyle=j?'#e61d40':fg;ctx.fillRect(x+7*j,16,4,h-32);
  }
 }
 ctx.fillStyle=team==='RUS'?fg:'#d92143';ctx.fillRect(0,0,w,5);
 texture.needsUpdate=true;
}
