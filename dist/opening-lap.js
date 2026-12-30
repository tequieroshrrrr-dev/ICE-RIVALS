import {BENCH_LAYOUT} from './goal-celebration-layout.js';
import {tick40} from './ir-motion.js';
import {showDuration59,openingShot59,openingCamera59} from './arena-cues59.js';
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const blend=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

// One unit per team leaves first, then the starting goalie and five.
// All paths are in rink metres and use one physical gate on each bench.
export function openingUnits(e){
 const active=e.state.players;
 return ['RUS','CAN'].flatMap(team=>[
   ...e.state.bench.filter(p=>p.team===team&&!p.goalie).slice(0,5),
   ...active.filter(p=>p.team===team&&p.goalie),
   ...active.filter(p=>p.team===team&&!p.goalie)
 ]);
}
function path(keys,t){
 let i=0;
 while(i+2<keys.length&&keys[i+1][0]<t)i++;
 const a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)];
 const dt=c[0]-b[0],u=clamp((t-b[0])/dt),k=ease(u);
 return [1,2].map(j=>blend(b[j],c[j],k)+dt*u*(1-u)*((1-u)*(c[j]-a[j])/(c[0]-a[0])-u*(d[j]-b[j])/(d[0]-b[0])));
}
export function beginLap(e){
 const s=e.state;if(s.shootout||s.phase!=='faceoff'||s.warmup)return false;
 const units=openingUnits(e),actors=[],slot={CAN:0,RUS:0};
 for(const src of units){
  const n=slot[src.team]++,side=Math.sign(BENCH_LAYOUT[src.team].x),lane=(n%5)*.49;
  const start=.72+n*.5+(side>0?.23:0),starter=s.players.includes(src),g=src.goalie;
  const keys=[[0,8,-13.68],[.55,8,-11.72],[1.55,10,-6],[2.65,15+lane,-1]];
  if(g)keys.push([3.8,20,-.35],[5.3,Math.abs(src.x),src.z],[6.2,Math.abs(src.x),src.z]);
  else if(!starter)keys.push([3.8,21+lane,4],[5.1,17,9-lane],[6.5,8,7-lane],[7.9,4,-.5],[9,6.6,-7.3],[9.8,8,-11.55],[10.35,8,-13.44]);
  else{
   const end=14.75-start;
   keys.push([3.85,20+lane,5],[5.35,13+lane,9-lane],[6.55,6+lane,5-lane],[end,Math.abs(src.x),src.z],[end+.66,Math.abs(src.x),src.z]);
  }
  const p={...src,faceoffReady:false,action:'skate',actionTimer:0,drawSet:0,goalieReady:0,skateDrive:1,edge34:null,heading:Math.PI/2};
  actors.push({p,keys,start,starter,side,heading:src.heading});
 }
 e.opening={actors,players:s.players,controlled:s.controlledId,bench:s.bench};
 const leads={};
 for(const a of actors)if(a.starter&&!a.p.goalie)leads[a.p.team]??=a.p.id;
 s.warmup={time:0,gate:0,arrivals:{},leads,shot59:openingShot59(0,leads)};
 s.players=[];s.phase='warmup';s.faceoff.active=false;s.controlledId=null;
 e.syncBench();return true;
}
export function endLap(e){
 if(!e?.opening)return false;
 const s=e.state,{players,controlled,bench}=e.opening;
 s.players=players;s.controlledId=controlled;s.bench=bench;s.warmup=null;e.opening=null;
 s.phase='faceoff';s.faceoff.active=true;return true;
}
export function advanceLap(e,dt){
 const s=e.state,w=s.warmup;
 w.time+=dt;
 if(w.time>=showDuration59){endLap(e);return;}
 if(w.time>=w.shot59.end)w.shot59=openingShot59(w.time,w.leads);
 w.gate=ease(w.time/.7)*(1-ease((w.time-6.75)/.82))+ease((w.time-9.48)/.86)*(1-ease((w.time-13.53)/.84));
 const skating=[];
 for(const a of e.opening.actors){
  const {p,keys,start,starter,side,heading}=a,t=w.time-start;
  if(t<0)continue;
  if(!starter&&t>=10.35){w.arrivals[p.id]=t-10.35;continue;}
  const [x,z]=path(keys,t),[fx,fz]=path(keys,t+.018);
  p.x=x*side;p.z=z;p.vx=side*(fx-x)/.018;p.vz=(fz-z)/.018;
  const speed=Math.hypot(p.vx,p.vz);
  if(speed>.08)p.heading=angle(p.heading,Math.atan2(p.vz,p.vx),1-Math.exp(-11*dt));
  if(starter)p.heading=angle(p.heading,heading,ease((t-keys.at(-2)[0]+.28)/.78));
  p.skateDrive=clamp(speed/4);p.skateBrake=starter?ease((t-keys.at(-2)[0]+.64)/.62)*clamp(speed/2):0;
  p.action=speed>.32?'skate':'idle';p.gazeYaw=p.heading;
  if(p.ir40)tick40(p,dt,s);
  skating.push(p);
 }
 s.players=skating;e.syncBench();
 const p=skating.find(p=>p.id===w.shot59.playerId);
 if(p){w.shot59.x=p.x;w.shot59.z=p.z;}
}
export function lapCamera(w,aspect){
 return openingCamera59(w,aspect);
}
