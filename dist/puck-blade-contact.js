import {sweepDiscAgainstCone} from './stick-training-collision.js';

// Experimental planar contact primitive. The blade's working point is a moving
// circular proxy, not the full blade mesh. It neither acquires possession nor
// moves the puck toward the stick; it only applies an impulse while closing.
// Not connected to the match engine until reception and releases are adapted.
export function advancePuckAgainstBlade({puck,bladeFrom,bladeTo,dt,puckRadius,bladeRadius,restitution=0}){
 const values=[puck?.x,puck?.z,puck?.vx,puck?.vz,bladeFrom?.x,bladeFrom?.z,bladeTo?.x,bladeTo?.z,dt,puckRadius,bladeRadius,restitution];
 if(values.some(v=>!Number.isFinite(v))||dt<=0||puckRadius<0||bladeRadius<0||restitution<0||restitution>1)throw new RangeError('Invalid blade contact inputs');
 const pv={x:puck.vx,z:puck.vz};
 const bv={x:(bladeTo.x-bladeFrom.x)/dt,z:(bladeTo.z-bladeFrom.z)/dt};
 const relativeFrom={x:puck.x-bladeFrom.x,z:puck.z-bladeFrom.z};
 const relativeTo={x:relativeFrom.x+(pv.x-bv.x)*dt,z:relativeFrom.z+(pv.z-bv.z)*dt};
 const hit=sweepDiscAgainstCone(relativeFrom,relativeTo,puckRadius,{x:0,z:0,radius:bladeRadius});
 if(!hit)return {puck:{...puck,x:puck.x+pv.x*dt,z:puck.z+pv.z*dt},contact:null};
 const closing=(pv.x-bv.x)*hit.nx+(pv.z-bv.z)*hit.nz;
 if(closing>=0)return {puck:{...puck,x:puck.x+pv.x*dt,z:puck.z+pv.z*dt},contact:null};
 const impulse=-(1+restitution)*closing;
 const vx=pv.x+impulse*hit.nx,vz=pv.z+impulse*hit.nz;
 const before=dt*hit.fraction,after=dt-before;
 return {puck:{...puck,x:puck.x+pv.x*before+vx*after,z:puck.z+pv.z*before+vz*after,vx,vz},
  contact:{fraction:hit.fraction,nx:hit.nx,nz:hit.nz,deltaVelocity:impulse,initialPenetration:hit.penetration}};
}
