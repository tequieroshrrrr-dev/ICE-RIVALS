import {RINK} from './rink.js';
import {predictGoaliePuck} from './goalie-post-play.js';
import {goalieCollisionRegion} from './goalie-collision-region.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Launch a puck toward a selected point. This uses the same free-puck
// predictor as the goalkeeper; a real shot can still hit another skater.
export function aimShot(origin,goalX,target,speed){
 const dx=goalX-origin.x,dz=target.z-origin.z,d=Math.max(.001,Math.hypot(dx,dz)),v=clamp(Number(speed)||30,5,55),t=Math.max(.04,d/v);
 return {x:origin.x,y:origin.y??RINK.puckHalfHeight,z:origin.z,vx:dx/d*v,vz:dz/d*v,vy:clamp((target.y-(origin.y??RINK.puckHalfHeight)+4.905*t*t)/t,.3,9.5),owner:null};
}

export function goalieForPreview(goalie,stance){
 const p={...goalie};
 if(stance==='ready'){p.goalieSaveDrop=0;p.goaliePostBlend=0;p.action='idle';p.actionTimer=0;}
 if(stance==='butterfly'){p.goalieSaveDrop=1;p.goaliePostBlend=0;p.action='save';p.actionTimer=.5;p.saveType='butterfly';p.saveAnticipating=false;}
 if(stance==='rvh'){p.goalieSaveDrop=1;p.goaliePostBlend=1;p.goaliePostLocalSide=p.goaliePostLocalSide||1;p.action='save';p.actionTimer=.5;p.saveType='pad';p.saveAnticipating=false;}
 return p;
}

export function analyseGoalCell(engine,goalie,origin,target,speed){
 const dir=engine.state.attack[goalie.team],goalX=-dir*RINK.goalLineX;
 const initial=aimShot(origin,goalX,target,speed);
 const prediction=predictGoaliePuck(initial,{goalX,dir,rink:RINK,postCollision:(...a)=>engine.postCollision(...a),netCollision:(...a)=>engine.netCollision(...a),rinkCollision:(...a)=>engine.rinkCollision(...a)});
 let collision=null,point=null;
 for(const p of prediction.points){const region=goalieCollisionRegion(goalie,p,dir);if(region){collision=region.kind;point={x:p.x,y:p.y,z:p.z,time:p.time};break;}}
 return {target,initial,goal:prediction.goal?{...prediction.goal}:null,trajectory:prediction.points.map(p=>({x:p.x,y:p.y,z:p.z,time:p.time})),collision,point};
}

export function goalMap(engine,goalie,{origin,speed=30,columns=15,rows=10}={}){
 const zBound=RINK.goalHalfWidth-RINK.puckRadius,yMin=RINK.puckHalfHeight,yMax=RINK.goalHeight-RINK.puckHalfHeight,cells=[];
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  const target={z:-zBound+(col+.5)*2*zBound/columns,y:yMin+(row+.5)*(yMax-yMin)/rows};
  cells.push({row,col,...analyseGoalCell(engine,goalie,origin,target,speed)});
 }
 const valid=cells.filter(c=>c.goal),open=valid.filter(c=>!c.collision).length;
 return {columns,rows,cells,valid:valid.length,open,openness:valid.length?open/valid.length:null};
}
