import {RINK} from './rink.js';

// Shared by the visible frame/net and physical contacts. Local +X points
// behind the goal line; the mouth is deliberately absent from net panels.
const width=RINK.goalHalfWidth+RINK.goalPostRadius;
export const GOAL_SHAPE=Object.freeze({width,backWidth:width*.51,depth:RINK.goalDepth,topDepth:RINK.goalDepth-.29,topY:1.14,barY:RINK.goalHeight+RINK.goalPostRadius});
const {backWidth:b,depth:d,topDepth:t,topY:h,barY:y}=GOAL_SHAPE;
export const GOAL_BASE_PAD=Object.freeze({center:[d-.068,.09,0],size:[.12,.18,b*2]});
const [px,py,pz]=GOAL_BASE_PAD.center,[sx,sy,sz]=GOAL_BASE_PAD.size.map(v=>v*.5);
const box=(x,y,z)=>[px+x*sx,py+y*sy,pz+z*sz];
export const GOAL_PAD_PANELS=[
  [box(-1,-1,-1),box(-1,1,-1),box(-1,1,1),box(-1,-1,1)],
  [box(1,-1,-1),box(1,1,-1),box(1,1,1),box(1,-1,1)],
  [box(-1,1,-1),box(-1,1,1),box(1,1,1),box(1,1,-1)],
  [box(-1,-1,-1),box(-1,-1,1),box(1,-1,1),box(1,-1,-1)],
  [box(-1,-1,-1),box(-1,1,-1),box(1,1,-1),box(1,-1,-1)],
  [box(-1,-1,1),box(-1,1,1),box(1,1,1),box(1,-1,1)],
];

// One rounded horseshoe, with a shorter rail over the net.
const r=RINK.goalPostRadius;
const stations=[[-1,0]];
for(let k=0;k<=8;k++){const a=k*Math.PI/16;stations.push([-b/width-(1-b/width)*Math.cos(a),.53+.47*Math.sin(a)]);}
stations.push(...stations.slice().reverse().map(([z,x])=>[-z,x]));
export const hoops=stations.map(([z,x])=>[[x*d,r,z*width],[x*t,y-(y-h)*x,z*width*(1-.08*x)]]);
export const GOAL_NET_PANELS=[],GOAL_FRAME_SEGMENTS=[[hoops[0][0],hoops[0][1]],[hoops.at(-1)[0],hoops.at(-1)[1]],[hoops[0][1],hoops.at(-1)[1]]];
const foot=p=>[p[0],0,p[2]];
for(let i=1;i<hoops.length;i++){
 const [l,a]=hoops[i-1],[m,c]=hoops[i];
 GOAL_FRAME_SEGMENTS.push([l,m],[a,c]);
 GOAL_NET_PANELS.push([foot(l),a,c,foot(m)]);
 if(i<=hoops.length/2-1)GOAL_NET_PANELS.push([a,hoops.at(-i)[1],hoops.at(-i-1)[1],c]);
}
GOAL_FRAME_SEGMENTS.push([[d,r,0],[t,h,0]]);
export function goalPanelPoint(panel,u,v){
  const weights=v>=u?[1-v,v-u,u,0]:[1-u,0,v,u-v];
  return [0,1,2].map(k=>panel.reduce((sum,p,i)=>sum+p[k]*weights[i],0));
}

export function goalNetLinePoints(){
 const lines=[];
 for(const p of GOAL_NET_PANELS){
  const n=Math.max(2,Math.round(Math.hypot(...p[3].map((x,i)=>x-p[0][i]))/.047)),m=p[0][1]===0?25:38;
  const point=(i,j)=>{
   const q=goalPanelPoint(p,i/n,j/m),s=Math.sin(Math.PI*j/m);
   if(p[0][1]===0){q[0]+=.026*s*q[0];q[2]*=1+.025*s*Math.min(1,q[0]*3);}
   else q[1]-=.033*s*Math.sin(Math.PI*q[0]/t);
   return q;
  };
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const a=point(i,j);
   if(i<n)lines.push(...a,...point(i+1,j));
   if(j<m)lines.push(...a,...point(i,j+1));
  }
 }
 return lines;
}
