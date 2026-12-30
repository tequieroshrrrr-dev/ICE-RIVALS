import {playerHudName} from './player-hud.js';
import {airName59} from './tv-roster59.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));

// A fixed attack axis keeps the stick directions stable. Cover short passes
// and a nearby defender together, but never drag the puck off screen to
// keep a distant controlled player in view.
export function iceFrame(puck,controlled,dir,aspect){
 const dx=controlled?controlled.x-puck.x:0,dz=controlled?controlled.z-puck.z:0;
 const vx=puck.vx||0,vz=puck.vz||0;
 const separation=Math.hypot(dx,dz);
 const zoom=clamp(1.10/Math.max(.1,aspect),1,1.45)*
   (1+clamp((separation-6)*.033,0,.28)+clamp((Math.hypot(vx,vz)-10)*.006,0,.10));
 const x=clamp(puck.x+clamp(dx*.30,-2.6,2.6)+clamp(vx*.11,-1.8,1.8),-26.3,26.3);
 const z=clamp(puck.z*.78+clamp(dz*.25,-1.8,1.8)+clamp(vz*.10,-1.2,1.2),-10.2,10.2);
 return {x:x+dir*1.05,z,zoom};
}

export function followIce(r,puck,controlled,dt,drawShot,cut){
 const dir=r.attackDirection||1;
 const frame=iceFrame(puck,controlled,dir,r.camera.aspect);
 // Zoom changes more slowly than tracking, especially during a change of player.
 const snap=cut||!r.iceZoom||!!drawShot;
 r.iceZoom=snap?frame.zoom:r.iceZoom+(frame.zoom-r.iceZoom)*(1-Math.exp(-dt*2.8));
 const dest=r.cameraDesired.set(frame.x-dir*15.2*r.iceZoom,15.8*r.iceZoom,frame.z);
 const target=r.tempV.set(frame.x,0,frame.z);
 if(drawShot)return r._frameDraw(drawShot,target);
 const mix=snap?1:1-Math.exp(-dt*5.8);
 r.camera.position.lerp(dest,mix);
 r.cameraTarget.lerp(target,mix);
 r.camera.up.set(0,1,0);
 r.camera.lookAt(r.cameraTarget);
}

// Screen-space aids track the drawn puck, including its carry animation and
// height. No sizing changes to the physical puck, line review or replay.
export function createIceHud(parent){
 const overlay=document.createElement('div');
 overlay.id='iceTrack73';
 overlay.hidden=true;
 overlay.innerHTML='<div class="skaterTag"><b></b><span></span></div><div class="puckDot"></div>';
 parent.append(overlay);
 const [tag,dot]=overlay.children;
 let lastId=null;
 const place=(el,x,y)=>{el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-50%)'};
 return (r,s,blocked)=>{
   if(blocked||!r?.iceTracking||s?.phase!=='playing'||s.shootout||s.paused||s.warmup){
     overlay.hidden=true;return;
   }
   const c=r.camera,v=r.tempV,w=window.innerWidth,h=window.innerHeight;
   c.updateMatrixWorld();
   overlay.hidden=false;
   v.copy(r.puckGroup.position).project(c);
   const px=(1+v.x)*w*.5,py=(1-v.y)*h*.5;
   dot.hidden=true; // The renderer draws the puck ring in rink coordinates.
   place(dot,px,py);
   const p=s.players.find(q=>q.id===(s.cpuMatch?s.puck.owner:s.controlledId));
   tag.hidden=!p;
   if(!p)return;
   if(lastId!==p.id){
     lastId=p.id;
     tag.children[0].textContent=p.number;
     tag.children[1].textContent=playerHudName({name:airName59(p.name,document.documentElement.lang==='en'),lastName:p.lastName});
     tag.dataset.team=p.team;
   }
   v.set(p.x,2.04,p.z).project(c);
   const x=(1+v.x)*w*.5,y=(1-v.y)*h*.5;
   v.set(p.x,0,p.z).project(c);
   const feet=(1-v.y)*h*.5;
   if(Math.abs(v.z)>1||Math.abs(v.x)>1||Math.abs(v.y)>1){
     if(s.cpuMatch){tag.hidden=true;return;}
     tag.dataset.edge=y>h?'down':y<0?'up':x<0?'left':'right';
     place(tag,clamp(x,34,w-34),clamp(feet,128,h-78));return;
   }
   const below=y<140||(Math.abs(px-x)<78&&Math.abs(py-y+15)<24);
   tag.dataset.edge=below?'below':'';
   place(tag,clamp(x,80,w-80),below?feet+36:y-15);
 };
}
