// Real simulation seconds, independent of the scoreboard's period compression.
export const HOLD_SECONDS=3;
export const COVER_MIN=1.25;
export const WHISTLE_PAUSE=1.65;

// Prefer a short outlet with a clear lane and space at the receiving end.
export function outletScore(keeper,target,opponents,dir){
 const dx=target.x-keeper.x,dz=target.z-keeper.z,d2=dx*dx+dz*dz;
 const distance=Math.sqrt(d2);
 if(distance<1.1||dx*dir<-.4)return -Infinity;
 let space=6;
 for(const o of opponents){
  const x=o.x-keeper.x,z=o.z-keeper.z;
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/d2));
  if(Math.hypot(x-dx*t,z-dz*t)<1.12)return -Infinity;
  space=Math.min(space,Math.hypot(x-dx,z-dz));
 }
 if(space<1.55)return -Infinity;
 return Math.min(3,space)-distance*.9;
}
