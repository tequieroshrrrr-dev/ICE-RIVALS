// Anatomical targets shared by live and archive goalkeeper retargeting.
// +X is anatomical left, +Z faces the shooter; metres in the existing rig.
export const GOALIE_LEG_TARGETS=Object.freeze({readyHip:.90,dropHip:.52,readyHalfWidth:.26,dropHalfWidth:.54,readyForward:.12,dropForward:-.18});
export function goalieKneePole(side,drop){
  const sign=side==='L'?1:-1,t=Math.max(0,Math.min(1,drop));
  // A source knee-minus-hip vector includes its sketch's limb lengths and
  // downward displacement. Retarget the bend direction instead: both knees
  // remain on their own side and lead the ankle toward the shooter.
  const ready=[.13122,-.364012,.248751],down=[.30,-1,1],a=Math.hypot(...ready),b=Math.hypot(...down);
  return ready.map((v,i)=>(v/a+(down[i]/b-v/a)*t)*(i===0?sign:1));
}
