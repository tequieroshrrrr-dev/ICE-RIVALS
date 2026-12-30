import {rail74} from './board74.js';
import {smooth,mix} from './edges34.js';

// During a check into the end boards the far skate can reach the
// rebound before either hand can safely bring the stick around.
// Use the clock of the check, never an actor-specific animation frame.
export function cushion76(player,q){
 if(!q||player.action!=='check'||player.goalie||!player.edge34?.weight47||!player.motion47)return null;
 const wall=rail74(player.x,player.z);
 if(!wall||wall.room>1.06)return null;
 const sn=Math.sin(player.heading),cs=Math.cos(player.heading);
 const u=sn*wall.x-cs*wall.z,v=cs*wall.x+sn*wall.z;
 const side=u<0?-1:1;
 const t=player.actionDuration-player.actionTimer;
 const x=q.x-player.x,z=q.z-player.z;
 const near=(1-smooth(x*x+z*z,1.28,3.24))*(1-smooth(q.y,.08,.28));
 if(!near)return null;
 const gain=near*smooth(t,.028,.164)*(1-smooth(t,.208,.36))*(1-smooth(wall.room,.56,1.06))*
  smooth(Math.abs(u),.10,.53)*smooth(side*(player.edge34.angular||0),.42,2.28);
 if(!(gain>0))return null;
 const release=smooth(t,.207,.323);

 const across=x*sn-z*cs,along=x*cs+z*sn;
 const x0=side*(.416-.14*release),z0=-.399+.61*release;
 const meet=smooth(t,.156,.188)*(1-smooth(t,.224,.25))*
  (1-smooth(Math.abs(across-x0),.08,.24))*(1-smooth(Math.abs(along-z0),.10,.32))*(1-smooth(q.y,.03,.15));
 const yaw=-Math.atan2(v,u*side)*side;
 const lift=(1-smooth(t,.09,.154))*smooth(t,.024,.068)*.068;
 const reach=mix(x0,across-.050*u,meet),depth=mix(z0,along-.050*v,meet);
 const offset=Math.max(0,u*reach+v*depth-wall.room+.115);
 return {gain,side,yaw,lift,x:reach-offset*u,z:depth-offset*v};
}

