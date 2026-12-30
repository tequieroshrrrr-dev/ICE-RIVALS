import {HockeyEngine} from './engine.js';
import {COURSE_CONES} from './skating-obstacle-course.js';
import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {SituationalSkillRuntime} from './situational-skills.js';
import {SkatingStateController} from './skating-state.js';

// Isolated practice uses the same acceleration, drag and stamina as the match.
export function createSkatingPractice(base,cones=COURSE_CONES){
 const player={...base,x:-16,z:0,vx:0,vz:0,heading:0,stamina:1,goalie:false,action:'idle',actionTimer:0};
 const skatingStates=new SkatingStateController();
 const context={state:{playerTeam:player.team,puck:{owner:null},players:[player]},difficulty:{speed:1},elapsed:0,situationalSkills:new SituationalSkillRuntime(),isComputerTeam:()=>false};let collisions=0;
 function reset(){Object.assign(player,{x:-16,z:0,vx:0,vz:0,heading:0,stamina:1,skateDrive:0,skateBrake:0,skateMode:null});skatingStates.reset(player);collisions=0;return player;}
 function tick(dt,{moveX=0,moveZ=0,sprint=false,backward=false}={}){
  dt=Math.max(0,Math.min(.05,Number(dt)||0));context.elapsed+=dt;const previousHeading=player.heading;
  HockeyEngine.prototype.skate.call(context,player,moveX,moveZ,sprint,dt);
  if(backward&&Math.hypot(moveX,moveZ)>.04){const target=Math.atan2(moveZ,moveX)+Math.PI,diff=Math.atan2(Math.sin(target-previousHeading),Math.cos(target-previousHeading));player.heading=previousHeading+diff*Math.min(1,dt*10);}
  player.x+=player.vx*dt;player.z+=player.vz*dt;player.x=Math.max(-RINK.halfLength+.5,Math.min(RINK.halfLength-.5,player.x));player.z=Math.max(-RINK.halfWidth+.5,Math.min(RINK.halfWidth-.5,player.z));
  for(const cone of cones){let dx=player.x-cone.x,dz=player.z-cone.z,d=Math.hypot(dx,dz),radius=cone.radius+.38;if(d>=radius)continue;if(d<1e-6){dx=1;dz=0;d=1;}const nx=dx/d,nz=dz/d;player.x=cone.x+nx*radius;player.z=cone.z+nz*radius;const into=player.vx*nx+player.vz*nz;if(into<0){player.vx-=into*nx;player.vz-=into*nz;collisions++;}}
  player.angularVelocity=dt?Math.atan2(Math.sin(player.heading-previousHeading),Math.cos(player.heading-previousHeading))/dt:0;player.skateMode=null;
  skatingStates.update(player,dt);
  const puck={...stickContactWorld(player),vx:player.vx,vz:player.vz,vy:0,held:true,visible:true};return {...player,puck};
 }
 return {player,reset,tick,get collisions(){return collisions;}};
}
